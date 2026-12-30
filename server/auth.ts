import { betterAuth } from "better-auth";
import { username } from "better-auth/plugins";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { getDb } from "./db";
import { authAccounts, authSessions, authUsers, authVerifications } from "../drizzle/schema";

export const PREVIEW_ORIGIN = "https://8328-ie3qh8ao5ol2uu6apqx0u-772ce7cb.sg1.manus.computer";
export const APP_ORIGIN = (process.env.APP_ORIGIN?.trim() || PREVIEW_ORIGIN).replace(/\/$/, "");

export async function getAuth() {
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
      schema: { authUsers, authSessions, authAccounts, authVerifications },
    }),
    plugins: [username()],
    emailAndPassword: { enabled: true, requireEmailVerification: false, autoSignIn: true },
    user: { modelName: "authUsers", fields: { emailVerified: "emailVerified", createdAt: "createdAt", updatedAt: "updatedAt" }, additionalFields: {
      role: { type: "string", required: false, defaultValue: "user", input: false },
    } },
    session: { modelName: "authSessions", fields: { userId: "userId", expiresAt: "expiresAt", createdAt: "createdAt", updatedAt: "updatedAt", ipAddress: "ipAddress", userAgent: "userAgent" } },
    account: { modelName: "authAccounts", fields: { accountId: "accountId", providerId: "providerId", userId: "userId", accessToken: "accessToken", refreshToken: "refreshToken", idToken: "idToken", accessTokenExpiresAt: "accessTokenExpiresAt", refreshTokenExpiresAt: "refreshTokenExpiresAt", createdAt: "createdAt", updatedAt: "updatedAt" } },
    verification: { modelName: "authVerifications", fields: { identifier: "identifier", value: "value", expiresAt: "expiresAt", createdAt: "createdAt", updatedAt: "updatedAt" } },
    advanced: {
      useSecureCookies: true,
      defaultCookieAttributes: { secure: true, sameSite: "none", httpOnly: true, path: "/" },
      trustedProxyHeaders: true,
    },
    onAPIError: { onError(error) { console.error("[Better Auth] Request failed", (error as { statusCode?: number }).statusCode ?? "unknown"); } },
  });
}
