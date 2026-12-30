import { createHash } from "node:crypto";

export type ProviderId = "server1" | "server2";

export type UpstreamService = {
  id: string;
  name: string;
  provider: ProviderId;
  upstreamPrice: number;
  upstreamCurrency: "VND" | "USD";
  priceUsd: number | null;
  stock: number | null;
  active: boolean;
};

export type CatalogResponse = {
  services: Array<Pick<UpstreamService, "id" | "name" | "provider" | "priceUsd" | "stock" | "active">>;
  fx: { vndToUsd: number; updatedAt: string } | null;
};

const MARKUP_USD = 0.02;
const FX_URL = "https://open.er-api.com/v6/latest/VND";
const SERVER1_URL = "https://gmail94.com/api/services";
const SERVER2_URL = "https://otpforyou.com/api/v1/services";
const REVALIDATE_MS = 5 * 60 * 1000;

let cached: { at: number; data: CatalogResponse } | undefined;

function roundUsdCents(value: number): number | null {
  if (!Number.isFinite(value) || value < 0) return null;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function finalUsdPrice(sourcePrice: number, vndToUsd?: number): number | null {
  if (!Number.isFinite(sourcePrice) || sourcePrice < 0) return null;
  return roundUsdCents(sourcePrice * (vndToUsd ?? 1) + MARKUP_USD);
}

/** Apply a per-account discount privately; callers should not mutate cached services. */
export function discountedUsdPrice(priceUsd: number | null, percent: number): number | null {
  if (priceUsd === null) return null;
  if (!Number.isFinite(priceUsd) || priceUsd < 0 || !Number.isFinite(percent) || percent < 0 || percent > 99.99) return null;
  return roundUsdCents(priceUsd * (1 - percent / 100));
}

export function normalizeName(name: string): string {
  return name.toLocaleLowerCase().replace(/[^a-z0-9]/g, "");
}

export function publicServiceId(provider: ProviderId, sourceId: string): string {
  const digest = createHash("sha256").update(`${provider}:${sourceId}`).digest("hex").slice(0, 24);
  return `svc_${digest}`;
}

export function toPublicCatalogService(service: UpstreamService): CatalogResponse["services"][number] {
  const name = service.name
    .replace(/https?:\/\/\S+|www\.\S+/gi, " ")
    .replace(/\b(?:[a-z0-9-]+\.)+(?:com|net|org|io|xyz|co|app|shop)\b/gi, " ")
    .replace(/\b(?:gmail94|otp[-_\s]*for[-_\s]*you)\b/gi, " ")
    .replace(/\s+/g, " ")
    .replace(/^[\s|:;,.-]+|[\s|:;,.-]+$/g, "") || "Gmail OTP";
  return {
    id: publicServiceId(service.provider, service.id),
    name,
    provider: service.provider,
    priceUsd: service.priceUsd === null ? null : roundUsdCents(service.priceUsd),
    stock: service.stock,
    active: service.active,
  };
}

function numberOrNull(value: unknown): number | null {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

async function fetchJson(url: string) {
  const response = await fetch(url, {
    headers: { Accept: "application/json", "User-Agent": "MailBridgeCatalog/1.0" },
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) throw new Error(`Upstream returned ${response.status}`);
  return response.json() as Promise<Record<string, any>>;
}

export async function loadCatalog(force = false): Promise<CatalogResponse> {
  if (!force && cached && Date.now() - cached.at < REVALIDATE_MS) return cached.data;

  const [one, two, exchange] = await Promise.allSettled([
    fetchJson(SERVER1_URL),
    fetchJson(SERVER2_URL),
    fetchJson(FX_URL),
  ]);

  const fxBody = exchange.status === "fulfilled" ? exchange.value : null;
  const rate = fxBody?.result === "success" ? numberOrNull(fxBody?.rates?.USD) : null;
  const fx = rate && fxBody?.time_last_update_utc
    ? { vndToUsd: rate, updatedAt: String(fxBody.time_last_update_utc) }
    : null;

  const services: UpstreamService[] = [];
  let server1: "live" | "unavailable" = "unavailable";
  let server2: "live" | "unavailable" = "unavailable";

  if (one.status === "fulfilled" && Array.isArray(one.value?.data)) {
    server1 = "live";
    for (const item of one.value.data) {
      const sourcePrice = numberOrNull(item?.price);
      if (sourcePrice === null || !item?.slug || !item?.name) continue;
      services.push({
        id: String(item.slug), name: String(item.name), provider: "server1",
        upstreamPrice: sourcePrice, upstreamCurrency: "VND",
        priceUsd: fx ? finalUsdPrice(sourcePrice, fx.vndToUsd) : null,
        stock: null, active: item.private !== true,
      });
    }
  }

  const server2Items = two.status === "fulfilled" ? two.value?.data?.services : null;
  if (Array.isArray(server2Items)) {
    server2 = "live";
    for (const item of server2Items) {
      if (!String(item?.code ?? "").startsWith("otp_gmail_") || item?.is_active !== true) continue;
      const sourcePrice = numberOrNull(item?.price);
      if (sourcePrice === null || !item?.code || !item?.name) continue;
      services.push({
        id: String(item.code), name: String(item.name), provider: "server2",
        upstreamPrice: sourcePrice, upstreamCurrency: "USD",
        priceUsd: finalUsdPrice(sourcePrice),
        stock: numberOrNull(item.stock), active: true,
      });
    }
  }

  const response: CatalogResponse = {
    services: services.map(toPublicCatalogService),
    fx,
  };
  if (server1 === "live" || server2 === "live") cached = { at: Date.now(), data: response };
  return response;
}
