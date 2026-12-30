// server/_core/index.ts
import "dotenv/config";
import express2 from "express";
import { createServer } from "http";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { toNodeHandler } from "better-auth/node";

// server/auth.ts
import { betterAuth } from "better-auth";
import { username } from "better-auth/plugins";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";

// server/db.ts
import { and, eq, isNull } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";

// drizzle/schema.ts
import { boolean, decimal, int, mysqlEnum, mysqlTable, text, timestamp, uniqueIndex, varchar, index } from "drizzle-orm/mysql-core";
var users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  teamRole: varchar("teamRole", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull()
});
var authUsers = mysqlTable("auth_users", {
  id: varchar("id", { length: 191 }).primaryKey(),
  name: text("name").notNull(),
  email: varchar("email", { length: 320 }).notNull().unique(),
  emailVerified: boolean("email_verified").default(false).notNull(),
  image: text("image"),
  username: varchar("username", { length: 64 }).unique(),
  displayUsername: varchar("display_username", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull()
});
var authSessions = mysqlTable("auth_sessions", {
  id: varchar("id", { length: 191 }).primaryKey(),
  expiresAt: timestamp("expires_at").notNull(),
  token: varchar("token", { length: 255 }).notNull().unique(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
  ipAddress: varchar("ip_address", { length: 255 }),
  userAgent: text("user_agent"),
  userId: varchar("user_id", { length: 191 }).notNull().references(() => authUsers.id, { onDelete: "cascade" })
}, (table) => [index("auth_sessions_user_idx").on(table.userId)]);
var authAccounts = mysqlTable("auth_accounts", {
  id: varchar("id", { length: 191 }).primaryKey(),
  accountId: varchar("account_id", { length: 191 }).notNull(),
  providerId: varchar("provider_id", { length: 191 }).notNull(),
  userId: varchar("user_id", { length: 191 }).notNull().references(() => authUsers.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: timestamp("access_token_expires_at"),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at"),
  scope: text("scope"),
  password: text("password"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull()
}, (table) => [index("auth_accounts_user_idx").on(table.userId)]);
var authVerifications = mysqlTable("auth_verifications", {
  id: varchar("id", { length: 191 }).primaryKey(),
  identifier: varchar("identifier", { length: 255 }).notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull()
}, (table) => [index("auth_verifications_identifier_idx").on(table.identifier)]);
var wallets = mysqlTable("wallets", {
  id: int("id").autoincrement().primaryKey(),
  userId: varchar("userId", { length: 191 }).notNull().references(() => authUsers.id),
  currency: varchar("currency", { length: 3 }).default("USD").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull()
}, (table) => [uniqueIndex("wallets_user_currency_uq").on(table.userId, table.currency)]);
var walletTopups = mysqlTable("wallet_topups", {
  id: int("id").autoincrement().primaryKey(),
  walletId: int("walletId").notNull().references(() => wallets.id),
  paymentId: varchar("paymentId", { length: 128 }).unique(),
  expectedUsd: decimal("expectedUsd", { precision: 12, scale: 2 }).notNull(),
  creditedUsd: decimal("creditedUsd", { precision: 12, scale: 2 }),
  status: mysqlEnum("status", ["creating", "pending", "paid", "failed", "expired"]).default("creating").notNull(),
  checkoutUrl: text("checkoutUrl"),
  paidCoin: varchar("paidCoin", { length: 32 }),
  txid: varchar("txid", { length: 160 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  settledAt: timestamp("settledAt")
}, (table) => [uniqueIndex("wallet_topups_txid_uq").on(table.txid)]);
var walletLedger = mysqlTable("wallet_ledger", {
  id: int("id").autoincrement().primaryKey(),
  walletId: int("walletId").notNull().references(() => wallets.id),
  topupId: int("topupId").references(() => walletTopups.id),
  amountUsd: decimal("amountUsd", { precision: 12, scale: 2 }).notNull(),
  entryType: mysqlEnum("entryType", ["topup_credit", "purchase_debit", "supplier_refund_credit", "adjustment"]).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull()
}, (table) => [uniqueIndex("wallet_ledger_topup_uq").on(table.topupId)]);
var adminBootstrapClaims = mysqlTable("admin_bootstrap_claims", {
  singleton: int("singleton").primaryKey(),
  claimedBy: varchar("claimed_by", { length: 191 }).notNull().references(() => authUsers.id),
  claimedAt: timestamp("claimed_at").defaultNow().notNull()
});
var adminResetTokens = mysqlTable("admin_reset_tokens", {
  id: varchar("id", { length: 191 }).primaryKey(),
  userId: varchar("user_id", { length: 191 }).notNull().references(() => authUsers.id),
  tokenHash: varchar("token_hash", { length: 64 }).notNull().unique(),
  validationBasis: text("validation_basis").notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  consumedAt: timestamp("consumed_at"),
  createdAt: timestamp("created_at").defaultNow().notNull()
});
var userDiscounts = mysqlTable("user_discounts", {
  userId: varchar("user_id", { length: 191 }).primaryKey().references(() => authUsers.id, { onDelete: "cascade" }),
  percent: decimal("percent", { precision: 5, scale: 2 }).notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull()
});
var supportMessages = mysqlTable("support_messages", {
  id: int("id").autoincrement().primaryKey(),
  userId: varchar("user_id", { length: 191 }).references(() => authUsers.id, { onDelete: "set null" }),
  username: varchar("username", { length: 64 }).notNull(),
  problem: text("problem").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull()
}, (table) => [index("support_messages_user_idx").on(table.userId), index("support_messages_created_idx").on(table.createdAt)]);

// server/db.ts
var IDLE_TIMEOUT_MS = 24e4;
var CONNECTION_LOST_CODES = /* @__PURE__ */ new Set(["PROTOCOL_CONNECTION_LOST", "ECONNRESET", "EPIPE"]);
function isConnectionLost(error) {
  const code = error?.code;
  return typeof code === "string" && CONNECTION_LOST_CODES.has(code);
}
function isReadStatement(query) {
  const sql = typeof query === "string" ? query : query?.sql;
  return typeof sql === "string" && /^\s*(select|show)\b/i.test(sql);
}
function createDb(uri) {
  const pool = mysql.createPool({
    uri,
    connectionLimit: 10,
    // mysql2 closes idle connections only when maxIdle is below connectionLimit.
    maxIdle: 5,
    idleTimeout: IDLE_TIMEOUT_MS
  });
  for (const method of ["query", "execute"]) {
    const run = pool[method].bind(pool);
    const runWithRetry = async (...args) => {
      try {
        return await run(...args);
      } catch (error) {
        if (!isReadStatement(args[0]) || !isConnectionLost(error)) throw error;
        return run(...args);
      }
    };
    Object.assign(pool, { [method]: runWithRetry });
  }
  return drizzle(pool);
}
var _db = null;
async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      _db = createDb(process.env.DATABASE_URL);
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
}

// server/auth.ts
var PREVIEW_ORIGIN = "https://8328-ie3qh8ao5ol2uu6apqx0u-772ce7cb.sg1.manus.computer";
var APP_ORIGIN = (process.env.APP_ORIGIN?.trim() || PREVIEW_ORIGIN).replace(/\/$/, "");
async function getAuth() {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret) throw new Error("Better Auth secret is not configured");
  return betterAuth({
    appName: "gmailotp",
    baseURL: APP_ORIGIN,
    secret,
    trustedOrigins: [APP_ORIGIN],
    database: drizzleAdapter(db, {
      provider: "mysql",
      schema: { authUsers, authSessions, authAccounts, authVerifications }
    }),
    plugins: [username()],
    emailAndPassword: { enabled: true, requireEmailVerification: false, autoSignIn: true },
    user: { modelName: "authUsers", fields: { emailVerified: "emailVerified", createdAt: "createdAt", updatedAt: "updatedAt" }, additionalFields: {
      role: { type: "string", required: false, defaultValue: "user", input: false }
    } },
    session: { modelName: "authSessions", fields: { userId: "userId", expiresAt: "expiresAt", createdAt: "createdAt", updatedAt: "updatedAt", ipAddress: "ipAddress", userAgent: "userAgent" } },
    account: { modelName: "authAccounts", fields: { accountId: "accountId", providerId: "providerId", userId: "userId", accessToken: "accessToken", refreshToken: "refreshToken", idToken: "idToken", accessTokenExpiresAt: "accessTokenExpiresAt", refreshTokenExpiresAt: "refreshTokenExpiresAt", createdAt: "createdAt", updatedAt: "updatedAt" } },
    verification: { modelName: "authVerifications", fields: { identifier: "identifier", value: "value", expiresAt: "expiresAt", createdAt: "createdAt", updatedAt: "updatedAt" } },
    advanced: {
      useSecureCookies: true,
      defaultCookieAttributes: { secure: true, sameSite: "none", httpOnly: true, path: "/" },
      trustedProxyHeaders: true
    },
    onAPIError: { onError(error) {
      console.error("[Better Auth] Request failed", error.statusCode ?? "unknown");
    } }
  });
}

// server/_core/publicConfig.ts
function publicPlatformConfig(env = process.env) {
  return {
    projectId: env.MANUS_PROJECT_ID ?? "",
    oauthPortalUrl: env.MANUS_OAUTH_PORTAL_URL ?? "",
    apiUrl: env.MANUS_API_URL ?? "",
    apiBrowserKey: env.MANUS_API_BROWSER_KEY ?? ""
  };
}
function publicPlatformScript(env = process.env) {
  const json = JSON.stringify(publicPlatformConfig(env)).replaceAll("<", "\\u003c");
  return `window.__MANUS_CONFIG__=${json};`;
}

// shared/const.ts
var ONE_YEAR_MS = 1e3 * 60 * 60 * 24 * 365;
var UNAUTHED_ERR_MSG = "Please login (10001)";
var NOT_ADMIN_ERR_MSG = "You do not have required permission (10002)";

// server/_core/trpc.ts
import { initTRPC, TRPCError } from "@trpc/server";
import superjson from "superjson";
var t = initTRPC.context().create({
  transformer: superjson
});
var router = t.router;
var publicProcedure = t.procedure;
var requireUser = t.middleware(async (opts) => {
  const { ctx, next } = opts;
  if (!ctx.user) {
    throw new TRPCError({ code: "UNAUTHORIZED", message: UNAUTHED_ERR_MSG });
  }
  return next({
    ctx: {
      ...ctx,
      user: ctx.user
    }
  });
});
var protectedProcedure = t.procedure.use(requireUser);
var adminProcedure = t.procedure.use(
  t.middleware(async (opts) => {
    const { ctx, next } = opts;
    if (!ctx.user || ctx.user.role !== "admin") {
      throw new TRPCError({ code: "FORBIDDEN", message: NOT_ADMIN_ERR_MSG });
    }
    return next({
      ctx: {
        ...ctx,
        user: ctx.user
      }
    });
  })
);

// server/routers.ts
import { and as and2, eq as eq2 } from "drizzle-orm";
import { TRPCError as TRPCError2 } from "@trpc/server";
import { z } from "zod";

// server/catalog.ts
import { createHash } from "node:crypto";
var MARKUP_USD = 0.02;
var FX_URL = "https://open.er-api.com/v6/latest/VND";
var SERVER1_URL = "https://gmail94.com/api/services";
var SERVER2_URL = "https://otpforyou.com/api/v1/services";
var REVALIDATE_MS = 5 * 60 * 1e3;
var cached;
function roundUsdCents(value) {
  if (!Number.isFinite(value) || value < 0) return null;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}
function finalUsdPrice(sourcePrice, vndToUsd) {
  if (!Number.isFinite(sourcePrice) || sourcePrice < 0) return null;
  return roundUsdCents(sourcePrice * (vndToUsd ?? 1) + MARKUP_USD);
}
function discountedUsdPrice(priceUsd, percent) {
  if (priceUsd === null) return null;
  if (!Number.isFinite(priceUsd) || priceUsd < 0 || !Number.isFinite(percent) || percent < 0 || percent > 99.99) return null;
  return roundUsdCents(priceUsd * (1 - percent / 100));
}
function publicServiceId(provider, sourceId) {
  const digest = createHash("sha256").update(`${provider}:${sourceId}`).digest("hex").slice(0, 24);
  return `svc_${digest}`;
}
function toPublicCatalogService(service) {
  const name = service.name.replace(/https?:\/\/\S+|www\.\S+/gi, " ").replace(/\b(?:[a-z0-9-]+\.)+(?:com|net|org|io|xyz|co|app|shop)\b/gi, " ").replace(/\b(?:gmail94|otp[-_\s]*for[-_\s]*you)\b/gi, " ").replace(/\s+/g, " ").replace(/^[\s|:;,.-]+|[\s|:;,.-]+$/g, "") || "Gmail OTP";
  return {
    id: publicServiceId(service.provider, service.id),
    name,
    provider: service.provider,
    priceUsd: service.priceUsd === null ? null : roundUsdCents(service.priceUsd),
    stock: service.stock,
    active: service.active
  };
}
function numberOrNull(value) {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}
async function fetchJson(url) {
  const response = await fetch(url, {
    headers: { Accept: "application/json", "User-Agent": "MailBridgeCatalog/1.0" },
    signal: AbortSignal.timeout(12e3)
  });
  if (!response.ok) throw new Error(`Upstream returned ${response.status}`);
  return response.json();
}
async function loadCatalog(force = false) {
  if (!force && cached && Date.now() - cached.at < REVALIDATE_MS) return cached.data;
  const [one, two, exchange] = await Promise.allSettled([
    fetchJson(SERVER1_URL),
    fetchJson(SERVER2_URL),
    fetchJson(FX_URL)
  ]);
  const fxBody = exchange.status === "fulfilled" ? exchange.value : null;
  const rate = fxBody?.result === "success" ? numberOrNull(fxBody?.rates?.USD) : null;
  const fx = rate && fxBody?.time_last_update_utc ? { vndToUsd: rate, updatedAt: String(fxBody.time_last_update_utc) } : null;
  const services = [];
  let server1 = "unavailable";
  let server2 = "unavailable";
  if (one.status === "fulfilled" && Array.isArray(one.value?.data)) {
    server1 = "live";
    for (const item of one.value.data) {
      const sourcePrice = numberOrNull(item?.price);
      if (sourcePrice === null || !item?.slug || !item?.name) continue;
      services.push({
        id: String(item.slug),
        name: String(item.name),
        provider: "server1",
        upstreamPrice: sourcePrice,
        upstreamCurrency: "VND",
        priceUsd: fx ? finalUsdPrice(sourcePrice, fx.vndToUsd) : null,
        stock: null,
        active: item.private !== true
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
        id: String(item.code),
        name: String(item.name),
        provider: "server2",
        upstreamPrice: sourcePrice,
        upstreamCurrency: "USD",
        priceUsd: finalUsdPrice(sourcePrice),
        stock: numberOrNull(item.stock),
        active: true
      });
    }
  }
  const response = {
    services: services.map(toPublicCatalogService),
    fx
  };
  if (server1 === "live" || server2 === "live") cached = { at: Date.now(), data: response };
  return response;
}

// server/contactRateLimit.ts
var CONTACT_WINDOW_MS = 10 * 60 * 1e3;
var CONTACT_MAX_ATTEMPTS = 5;
var attemptsByKey = /* @__PURE__ */ new Map();
function consumeContactRateLimit(key, now = Date.now()) {
  const cutoff = now - CONTACT_WINDOW_MS;
  const recent = (attemptsByKey.get(key) ?? []).filter((timestamp2) => timestamp2 > cutoff);
  if (recent.length >= CONTACT_MAX_ATTEMPTS) {
    attemptsByKey.set(key, recent);
    return false;
  }
  recent.push(now);
  attemptsByKey.set(key, recent);
  return true;
}

// server/routers.ts
function affectedRowsOf(result) {
  const header = Array.isArray(result) ? result[0] : result;
  const affectedRows = header?.affectedRows;
  return typeof affectedRows === "number" ? affectedRows : 0;
}
var appRouter = router({
  auth: router({
    me: publicProcedure.query(({ ctx }) => ctx.user)
  }),
  catalog: router({
    personalized: publicProcedure.query(async ({ ctx }) => {
      if (!ctx.user) throw new TRPCError2({ code: "UNAUTHORIZED" });
      ctx.res.setHeader("Cache-Control", "private, no-store");
      const db = await getDb();
      if (!db) throw new TRPCError2({ code: "INTERNAL_SERVER_ERROR" });
      const [catalog, discounts] = await Promise.all([
        loadCatalog(),
        db.select({ percent: userDiscounts.percent }).from(userDiscounts).where(eq2(userDiscounts.userId, ctx.user.id)).limit(1)
      ]);
      const percent = discounts.length ? Number(discounts[0].percent) : 0;
      return {
        ...catalog,
        discountPercent: percent,
        isNonBindingPreview: true,
        services: catalog.services.map((service) => ({ ...service, priceUsd: discountedUsdPrice(service.priceUsd, percent) }))
      };
    })
  }),
  contact: router({
    submit: publicProcedure.input(z.object({ username: z.string().trim().min(1).max(64), problem: z.string().trim().min(1).max(5e3) })).mutation(async ({ ctx, input }) => {
      const rateLimitKey = ctx.user ? `user:${ctx.user.id}` : `ip:${ctx.req.ip || "unknown"}`;
      if (!consumeContactRateLimit(rateLimitKey)) {
        throw new TRPCError2({ code: "TOO_MANY_REQUESTS", message: "Please try again later." });
      }
      const db = await getDb();
      if (!db) throw new TRPCError2({ code: "INTERNAL_SERVER_ERROR" });
      await db.insert(supportMessages).values({ username: input.username, problem: input.problem, userId: ctx.user?.id ?? null });
      return { success: true };
    })
  }),
  admin: router({
    bootstrapStatus: publicProcedure.query(async ({ ctx }) => {
      if (!ctx.user) throw new TRPCError2({ code: "UNAUTHORIZED" });
      if (ctx.user.role === "admin") return { available: false };
      const db = await getDb();
      if (!db) throw new TRPCError2({ code: "INTERNAL_SERVER_ERROR" });
      const [admins, claims] = await Promise.all([
        db.select({ id: authUsers.id }).from(authUsers).where(eq2(authUsers.role, "admin")).limit(1),
        db.select({ singleton: adminBootstrapClaims.singleton }).from(adminBootstrapClaims).where(eq2(adminBootstrapClaims.singleton, 1)).limit(1)
      ]);
      return { available: admins.length === 0 && claims.length === 0 };
    }),
    summary: adminProcedure.query(async () => {
      const db = await getDb();
      if (!db) throw new Error("Database unavailable");
      const [accounts, walletRows, topups, ledger, discounts, messages] = await Promise.all([
        db.select({ id: authUsers.id, username: authUsers.username, email: authUsers.email, createdAt: authUsers.createdAt, role: authUsers.role }).from(authUsers),
        db.select({ id: wallets.id, userId: wallets.userId, currency: wallets.currency, createdAt: wallets.createdAt }).from(wallets),
        db.select({ id: walletTopups.id, walletId: walletTopups.walletId, expectedUsd: walletTopups.expectedUsd, creditedUsd: walletTopups.creditedUsd, status: walletTopups.status, createdAt: walletTopups.createdAt, settledAt: walletTopups.settledAt }).from(walletTopups),
        db.select({ id: walletLedger.id, walletId: walletLedger.walletId, topupId: walletLedger.topupId, amountUsd: walletLedger.amountUsd, entryType: walletLedger.entryType, createdAt: walletLedger.createdAt }).from(walletLedger),
        db.select({ userId: userDiscounts.userId, percent: userDiscounts.percent }).from(userDiscounts),
        db.select({ id: supportMessages.id, userId: supportMessages.userId, username: supportMessages.username, problem: supportMessages.problem, createdAt: supportMessages.createdAt }).from(supportMessages).orderBy(supportMessages.createdAt)
      ]);
      return { accounts, wallets: walletRows, topups, ledger, discounts, messages };
    }),
    setDiscount: adminProcedure.input(z.object({ userId: z.string().min(1).max(191), percent: z.number().finite().min(0.01).max(99.99) })).mutation(async ({ input }) => {
      const db = await getDb();
      if (!db) throw new TRPCError2({ code: "INTERNAL_SERVER_ERROR" });
      const [target] = await db.select({ id: authUsers.id, role: authUsers.role }).from(authUsers).where(eq2(authUsers.id, input.userId)).limit(1);
      if (!target || target.role !== "user") throw new TRPCError2({ code: "NOT_FOUND", message: "Regular account not found." });
      await db.insert(userDiscounts).values({ userId: input.userId, percent: input.percent.toFixed(2) }).onDuplicateKeyUpdate({ set: { percent: input.percent.toFixed(2) } });
      return { success: true };
    }),
    removeDiscount: adminProcedure.input(z.object({ userId: z.string().min(1).max(191) })).mutation(async ({ input }) => {
      const db = await getDb();
      if (!db) throw new TRPCError2({ code: "INTERNAL_SERVER_ERROR" });
      await db.delete(userDiscounts).where(eq2(userDiscounts.userId, input.userId));
      return { success: true };
    }),
    deleteAccount: adminProcedure.input(z.object({ userId: z.string().min(1).max(191) })).mutation(async ({ ctx, input }) => {
      if (input.userId === ctx.user.id) {
        throw new TRPCError2({ code: "FORBIDDEN", message: "You cannot delete your own administrator account." });
      }
      const db = await getDb();
      if (!db) throw new TRPCError2({ code: "INTERNAL_SERVER_ERROR" });
      try {
        return await db.transaction(async (tx) => {
          const [target] = await tx.select({ id: authUsers.id, role: authUsers.role }).from(authUsers).where(eq2(authUsers.id, input.userId)).limit(1);
          if (!target) throw new TRPCError2({ code: "NOT_FOUND", message: "Account not found." });
          if (target.role !== "user") {
            throw new TRPCError2({ code: "FORBIDDEN", message: "Administrator accounts are protected." });
          }
          const targetWallets = await tx.select({ id: wallets.id }).from(wallets).where(eq2(wallets.userId, target.id));
          for (const wallet of targetWallets) {
            const [topup] = await tx.select({ id: walletTopups.id }).from(walletTopups).where(eq2(walletTopups.walletId, wallet.id)).limit(1);
            const [entry] = await tx.select({ id: walletLedger.id }).from(walletLedger).where(eq2(walletLedger.walletId, wallet.id)).limit(1);
            if (topup || entry) {
              throw new TRPCError2({ code: "PRECONDITION_FAILED", message: "This account has financial history and cannot be deleted." });
            }
          }
          await tx.delete(adminResetTokens).where(eq2(adminResetTokens.userId, target.id));
          await tx.delete(supportMessages).where(eq2(supportMessages.userId, target.id));
          await tx.delete(wallets).where(eq2(wallets.userId, target.id));
          const deleted = await tx.delete(authUsers).where(and2(eq2(authUsers.id, target.id), eq2(authUsers.role, "user")));
          if (affectedRowsOf(deleted) !== 1) {
            throw new TRPCError2({ code: "CONFLICT", message: "The account changed during deletion; no account was deleted." });
          }
          return { success: true };
        });
      } catch (cause) {
        if (cause instanceof TRPCError2) throw cause;
        throw new TRPCError2({ code: "INTERNAL_SERVER_ERROR", message: "Account deletion failed safely." });
      }
    }),
    bootstrap: publicProcedure.input(z.object({ token: z.string().min(1).max(4096) })).mutation(async ({ ctx, input }) => {
      if (!ctx.user) throw new TRPCError2({ code: "UNAUTHORIZED" });
      if (ctx.user.role === "admin") throw new TRPCError2({ code: "CONFLICT", message: "Already an administrator" });
      const expected = process.env.GMAILOTP_ADMIN_BOOTSTRAP_TOKEN;
      const supplied = input.token;
      if (!expected) throw new TRPCError2({ code: "FORBIDDEN", message: "Invalid bootstrap token" });
      const { timingSafeEqual } = await import("node:crypto");
      const a = Buffer.from(supplied);
      const b = Buffer.from(expected);
      if (a.length !== b.length || !timingSafeEqual(a, b)) {
        throw new TRPCError2({ code: "FORBIDDEN", message: "Invalid bootstrap token" });
      }
      const db = await getDb();
      if (!db) throw new TRPCError2({ code: "INTERNAL_SERVER_ERROR" });
      try {
        await db.transaction(async (tx) => {
          const admins = await tx.select({ id: authUsers.id }).from(authUsers).where(eq2(authUsers.role, "admin")).limit(1);
          if (admins.length) throw new Error("BOOTSTRAP_CLOSED");
          await tx.insert(adminBootstrapClaims).values({ singleton: 1, claimedBy: ctx.user.id });
          const changed = await tx.update(authUsers).set({ role: "admin" }).where(and2(eq2(authUsers.id, ctx.user.id), eq2(authUsers.role, "user")));
          if (affectedRowsOf(changed) !== 1) throw new Error("BOOTSTRAP_USER_CHANGED");
        });
        return { success: true };
      } catch {
        throw new TRPCError2({ code: "CONFLICT", message: "Bootstrap is no longer available" });
      }
    })
  })
});

// server/_core/context.ts
async function createContext(opts) {
  try {
    const auth = await getAuth();
    const headers = new Headers();
    for (const [key, value] of Object.entries(opts.req.headers)) {
      if (typeof value === "string") headers.set(key, value);
      else if (Array.isArray(value)) headers.set(key, value.join(", "));
    }
    const session = await auth.api.getSession({ headers });
    return { req: opts.req, res: opts.res, user: session ? { id: session.user.id, role: String(session.user.role ?? "user"), name: session.user.name, email: session.user.email } : null };
  } catch {
    return { req: opts.req, res: opts.res, user: null };
  }
}

// server/_core/vite.ts
import express from "express";
import fs2 from "fs";
import { nanoid } from "nanoid";
import path2 from "path";
import { createServer as createViteServer } from "vite";

// vite.config.ts
import { jsxLocPlugin } from "@builder.io/vite-plugin-jsx-loc";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import fs from "node:fs";
import path from "node:path";
import { defineConfig } from "vite";
var PROJECT_ROOT = import.meta.dirname;
var LOG_DIR = path.join(PROJECT_ROOT, ".manus-logs");
var MAX_LOG_SIZE_BYTES = 1 * 1024 * 1024;
var TRIM_TARGET_BYTES = Math.floor(MAX_LOG_SIZE_BYTES * 0.6);
function ensureLogDir() {
  if (!fs.existsSync(LOG_DIR)) {
    fs.mkdirSync(LOG_DIR, { recursive: true });
  }
}
function trimLogFile(logPath, maxSize) {
  try {
    if (!fs.existsSync(logPath) || fs.statSync(logPath).size <= maxSize) {
      return;
    }
    const lines = fs.readFileSync(logPath, "utf-8").split("\n");
    const keptLines = [];
    let keptBytes = 0;
    const targetSize = TRIM_TARGET_BYTES;
    for (let i = lines.length - 1; i >= 0; i--) {
      const lineBytes = Buffer.byteLength(`${lines[i]}
`, "utf-8");
      if (keptBytes + lineBytes > targetSize) break;
      keptLines.unshift(lines[i]);
      keptBytes += lineBytes;
    }
    fs.writeFileSync(logPath, keptLines.join("\n"), "utf-8");
  } catch {
  }
}
function writeToLogFile(source, entries) {
  if (entries.length === 0) return;
  ensureLogDir();
  const logPath = path.join(LOG_DIR, `${source}.log`);
  const lines = entries.map((entry) => {
    const ts = (/* @__PURE__ */ new Date()).toISOString();
    return `[${ts}] ${JSON.stringify(entry)}`;
  });
  fs.appendFileSync(logPath, `${lines.join("\n")}
`, "utf-8");
  trimLogFile(logPath, MAX_LOG_SIZE_BYTES);
}
function vitePluginManusDebugCollector() {
  return {
    name: "manus-debug-collector",
    transformIndexHtml(html) {
      if (process.env.NODE_ENV === "production") {
        return html;
      }
      return {
        html,
        tags: [
          {
            tag: "script",
            attrs: {
              src: "/__manus__/debug-collector.js"
            },
            injectTo: "head"
          }
        ]
      };
    },
    configureServer(server) {
      server.middlewares.use("/__manus__/logs", (req, res, next) => {
        if (req.method !== "POST") {
          return next();
        }
        const handlePayload = (payload) => {
          if (payload.consoleLogs?.length > 0) {
            writeToLogFile("browserConsole", payload.consoleLogs);
          }
          if (payload.networkRequests?.length > 0) {
            writeToLogFile("networkRequests", payload.networkRequests);
          }
          if (payload.sessionEvents?.length > 0) {
            writeToLogFile("sessionReplay", payload.sessionEvents);
          }
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ success: true }));
        };
        const reqBody = req.body;
        if (reqBody && typeof reqBody === "object") {
          try {
            handlePayload(reqBody);
          } catch (e) {
            res.writeHead(400, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ success: false, error: String(e) }));
          }
          return;
        }
        let body = "";
        req.on("data", (chunk) => {
          body += chunk.toString();
        });
        req.on("end", () => {
          try {
            const payload = JSON.parse(body);
            handlePayload(payload);
          } catch (e) {
            res.writeHead(400, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ success: false, error: String(e) }));
          }
        });
      });
    }
  };
}
function vitePluginPublicPlatformConfig() {
  return {
    name: "manus-public-platform-config",
    configureServer(server) {
      server.middlewares.use("/api/platform/config.js", (_req, res) => {
        res.setHeader("Content-Type", "application/javascript");
        res.setHeader("Cache-Control", "no-store");
        res.end(publicPlatformScript());
      });
    },
    generateBundle() {
      this.emitFile({ type: "asset", fileName: "api/platform/config.js", source: publicPlatformScript() });
    }
  };
}
var plugins = [vitePluginPublicPlatformConfig(), react(), tailwindcss(), jsxLocPlugin(), vitePluginManusDebugCollector()];
var vite_config_default = defineConfig({
  plugins,
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "client", "src"),
      "@shared": path.resolve(import.meta.dirname, "shared"),
      "@assets": path.resolve(import.meta.dirname, "attached_assets")
    }
  },
  envDir: path.resolve(import.meta.dirname),
  root: path.resolve(import.meta.dirname, "client"),
  publicDir: path.resolve(import.meta.dirname, "client", "public"),
  build: {
    outDir: path.resolve(import.meta.dirname, "dist/public"),
    emptyOutDir: true
  },
  server: {
    host: true,
    allowedHosts: [
      ".manuspre.computer",
      ".manus.computer",
      ".manus-asia.computer",
      ".manuscomputer.ai",
      ".manusvm.computer",
      "localhost",
      "127.0.0.1"
    ],
    fs: {
      strict: true,
      // Setting deny replaces Vite's defaults, so they are repeated here first. Then dotfiles, and the
      // browser debug logs: they can hold request data of the people testing the Preview.
      deny: [".env", ".env.*", "*.{crt,pem}", "**/.git/**", "**/.*", "**/.manus-logs/**"]
    }
  }
});

// server/_core/vite.ts
async function setupVite(app, server) {
  const serverOptions = {
    middlewareMode: true,
    hmr: { server },
    allowedHosts: true
  };
  const vite = await createViteServer({
    ...vite_config_default,
    configFile: false,
    // Keep the file-serving limits of vite.config.ts; only the options above differ here.
    server: { ...vite_config_default.server, ...serverOptions },
    appType: "custom"
  });
  app.use(vite.middlewares);
  app.use("*", async (req, res, next) => {
    const url = req.originalUrl;
    try {
      const clientTemplate = path2.resolve(
        import.meta.dirname,
        "../..",
        "client",
        "index.html"
      );
      let template = await fs2.promises.readFile(clientTemplate, "utf-8");
      template = template.replace(
        `src="/src/main.tsx"`,
        `src="/src/main.tsx?v=${nanoid()}"`
      );
      const page = await vite.transformIndexHtml(url, template);
      res.status(200).set({ "Content-Type": "text/html" }).end(page);
    } catch (e) {
      vite.ssrFixStacktrace(e);
      next(e);
    }
  });
}
function serveStatic(app) {
  const distPath = process.env.NODE_ENV === "development" ? path2.resolve(import.meta.dirname, "../..", "dist", "public") : path2.resolve(import.meta.dirname, "public");
  if (!fs2.existsSync(distPath)) {
    console.error(
      `Could not find the build directory: ${distPath}, make sure to build the client first`
    );
  }
  app.use(express.static(distPath));
  app.get("/404", (_req, res) => {
    res.status(404).sendFile(path2.resolve(distPath, "index.html"));
  });
  app.use("*", (_req, res) => {
    res.sendFile(path2.resolve(distPath, "index.html"));
  });
}

// server/_core/index.ts
async function createApp(options = {}) {
  const app = express2();
  app.all("/api/auth/*", async (req, res, next) => {
    try {
      const auth = await getAuth();
      await toNodeHandler(auth)(req, res);
    } catch (error) {
      next(error);
    }
  });
  app.use(express2.json({ limit: "50mb" }));
  app.use(express2.urlencoded({ limit: "50mb", extended: true }));
  app.get("/api/health", (_req, res) => res.json({ status: "ok" }));
  const catalogHandler = async (req, res) => {
    try {
      const provider = typeof req.query.provider === "string" ? req.query.provider : void 0;
      if (provider && provider !== "server1" && provider !== "server2") {
        res.status(400).json({ error: "invalid_provider", message: "provider must be server1 or server2" });
        return;
      }
      const catalog = await loadCatalog();
      const services = provider ? catalog.services.filter((service) => service.provider === provider) : catalog.services;
      res.set("Cache-Control", "public, max-age=60, stale-while-revalidate=300").json({ ...catalog, services });
    } catch {
      res.status(502).json({ error: "catalog_unavailable" });
    }
  };
  app.get("/api/catalog", catalogHandler);
  app.get("/api/v1/services", catalogHandler);
  app.get("/api/platform/config.js", (_req, res) => {
    res.set("Cache-Control", "no-store").type("application/javascript").send(publicPlatformScript());
  });
  app.use(
    "/api/trpc",
    createExpressMiddleware({
      router: appRouter,
      createContext
    })
  );
  if (options.serveStaticFiles) {
    const server = createServer(app);
    if (process.env.NODE_ENV === "development") {
      await setupVite(app, server);
    } else {
      serveStatic(app);
    }
  }
  return app;
}
async function startServer() {
  const app = await createApp({ serveStaticFiles: true });
  const server = createServer(app);
  const port = Number(process.env.PORT || "3000");
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Invalid PORT");
  server.on("error", (error) => {
    console.error("Server failed:", error.message);
    process.exit(1);
  });
  server.listen(port, "0.0.0.0", () => console.log(`Server listening on port ${port}`));
}
if (process.env.VERCEL !== "1") {
  startServer().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
export {
  createApp
};
