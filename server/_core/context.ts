import type { CreateExpressContextOptions } from "@trpc/server/adapters/express";
import { getAuth } from "../auth";

export type TrpcContext = { req: CreateExpressContextOptions["req"]; res: CreateExpressContextOptions["res"]; user: { id: string; role: string; name: string; email: string } | null };
export async function createContext(opts: CreateExpressContextOptions): Promise<TrpcContext> {
  try { const auth = await getAuth(); const headers = new Headers(); for (const [key, value] of Object.entries(opts.req.headers)) { if (typeof value === "string") headers.set(key, value); else if (Array.isArray(value)) headers.set(key, value.join(", ")); } const session = await auth.api.getSession({ headers });
    return { req: opts.req, res: opts.res, user: session ? { id: session.user.id, role: String((session.user as any).role ?? "user"), name: session.user.name, email: session.user.email } : null };
  } catch { return { req: opts.req, res: opts.res, user: null }; }
}
