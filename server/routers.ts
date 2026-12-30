import { adminProcedure, publicProcedure, router } from "./_core/trpc";
import { getDb } from "./db";
import { adminBootstrapClaims, adminResetTokens, authUsers, wallets, walletTopups, walletLedger, userDiscounts, supportMessages } from "../drizzle/schema";
import { and, eq } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { discountedUsdPrice, loadCatalog } from "./catalog";
import { consumeContactRateLimit } from "./contactRateLimit";

function affectedRowsOf(result: unknown): number {
  const header = Array.isArray(result) ? result[0] : result;
  const affectedRows = (header as { affectedRows?: unknown } | null)?.affectedRows;
  return typeof affectedRows === "number" ? affectedRows : 0;
}

export const appRouter = router({
  auth: router({
    me: publicProcedure.query(({ ctx }) => ctx.user),
  }),
  catalog: router({
    personalized: publicProcedure.query(async ({ ctx }) => {
      if (!ctx.user) throw new TRPCError({ code: "UNAUTHORIZED" });
      ctx.res.setHeader("Cache-Control", "private, no-store");
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const [catalog, discounts] = await Promise.all([
        loadCatalog(),
        db.select({ percent: userDiscounts.percent }).from(userDiscounts).where(eq(userDiscounts.userId, ctx.user.id)).limit(1),
      ]);
      const percent = discounts.length ? Number(discounts[0].percent) : 0;
      return { ...catalog, discountPercent: percent, isNonBindingPreview: true,
        services: catalog.services.map(service => ({ ...service, priceUsd: discountedUsdPrice(service.priceUsd, percent) })) };
    }),
  }),
  contact: router({
    submit: publicProcedure.input(z.object({ username: z.string().trim().min(1).max(64), problem: z.string().trim().min(1).max(5000) })).mutation(async ({ ctx, input }) => {
      const rateLimitKey = ctx.user ? `user:${ctx.user.id}` : `ip:${ctx.req.ip || "unknown"}`;
      if (!consumeContactRateLimit(rateLimitKey)) {
        throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "Please try again later." });
      }
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      await db.insert(supportMessages).values({ username: input.username, problem: input.problem, userId: ctx.user?.id ?? null });
      return { success: true as const };
    }),
  }),
  admin: router({
    bootstrapStatus: publicProcedure.query(async ({ ctx }) => {
      if (!ctx.user) throw new TRPCError({ code: "UNAUTHORIZED" });
      if (ctx.user.role === "admin") return { available: false };
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const [admins, claims] = await Promise.all([
        db.select({ id: authUsers.id }).from(authUsers).where(eq(authUsers.role, "admin")).limit(1),
        db.select({ singleton: adminBootstrapClaims.singleton }).from(adminBootstrapClaims).where(eq(adminBootstrapClaims.singleton, 1)).limit(1),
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
        db.select({ id: supportMessages.id, userId: supportMessages.userId, username: supportMessages.username, problem: supportMessages.problem, createdAt: supportMessages.createdAt }).from(supportMessages).orderBy(supportMessages.createdAt),
      ]);
      return { accounts, wallets: walletRows, topups, ledger, discounts, messages };
    }),
    setDiscount: adminProcedure.input(z.object({ userId: z.string().min(1).max(191), percent: z.number().finite().min(0.01).max(99.99) })).mutation(async ({ input }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const [target] = await db.select({ id: authUsers.id, role: authUsers.role }).from(authUsers).where(eq(authUsers.id, input.userId)).limit(1);
      if (!target || target.role !== "user") throw new TRPCError({ code: "NOT_FOUND", message: "Regular account not found." });
      await db.insert(userDiscounts).values({ userId: input.userId, percent: input.percent.toFixed(2) }).onDuplicateKeyUpdate({ set: { percent: input.percent.toFixed(2) } });
      return { success: true as const };
    }),
    removeDiscount: adminProcedure.input(z.object({ userId: z.string().min(1).max(191) })).mutation(async ({ input }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      await db.delete(userDiscounts).where(eq(userDiscounts.userId, input.userId));
      return { success: true as const };
    }),
    deleteAccount: adminProcedure
      .input(z.object({ userId: z.string().min(1).max(191) }))
      .mutation(async ({ ctx, input }) => {
        if (input.userId === ctx.user.id) {
          throw new TRPCError({ code: "FORBIDDEN", message: "You cannot delete your own administrator account." });
        }
        const db = await getDb();
        if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });

        try {
          return await db.transaction(async tx => {
            const [target] = await tx.select({ id: authUsers.id, role: authUsers.role })
              .from(authUsers).where(eq(authUsers.id, input.userId)).limit(1);
            if (!target) throw new TRPCError({ code: "NOT_FOUND", message: "Account not found." });
            if (target.role !== "user") {
              throw new TRPCError({ code: "FORBIDDEN", message: "Administrator accounts are protected." });
            }

            const targetWallets = await tx.select({ id: wallets.id }).from(wallets).where(eq(wallets.userId, target.id));
            for (const wallet of targetWallets) {
              const [topup] = await tx.select({ id: walletTopups.id }).from(walletTopups).where(eq(walletTopups.walletId, wallet.id)).limit(1);
              const [entry] = await tx.select({ id: walletLedger.id }).from(walletLedger).where(eq(walletLedger.walletId, wallet.id)).limit(1);
              if (topup || entry) {
                throw new TRPCError({ code: "PRECONDITION_FAILED", message: "This account has financial history and cannot be deleted." });
              }
            }

            await tx.delete(adminResetTokens).where(eq(adminResetTokens.userId, target.id));
            await tx.delete(supportMessages).where(eq(supportMessages.userId, target.id));
            await tx.delete(wallets).where(eq(wallets.userId, target.id));
            const deleted = await tx.delete(authUsers).where(and(eq(authUsers.id, target.id), eq(authUsers.role, "user")));
            if (affectedRowsOf(deleted) !== 1) {
              throw new TRPCError({ code: "CONFLICT", message: "The account changed during deletion; no account was deleted." });
            }
            return { success: true as const };
          });
        } catch (cause) {
          if (cause instanceof TRPCError) throw cause;
          throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Account deletion failed safely." });
        }
      }),
    bootstrap: publicProcedure
      .input(z.object({ token: z.string().min(1).max(4096) }))
      .mutation(async ({ ctx, input }) => {
        if (!ctx.user) throw new TRPCError({ code: "UNAUTHORIZED" });
        if (ctx.user.role === "admin") throw new TRPCError({ code: "CONFLICT", message: "Already an administrator" });
        const expected = process.env.GMAILOTP_ADMIN_BOOTSTRAP_TOKEN;
        const supplied = input.token;
        if (!expected) throw new TRPCError({ code: "FORBIDDEN", message: "Invalid bootstrap token" });
        const { timingSafeEqual } = await import("node:crypto");
        const a = Buffer.from(supplied);
        const b = Buffer.from(expected);
        if (a.length !== b.length || !timingSafeEqual(a, b)) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Invalid bootstrap token" });
        }
        const db = await getDb();
        if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        try {
          await db.transaction(async tx => {
            const admins = await tx.select({ id: authUsers.id }).from(authUsers).where(eq(authUsers.role, "admin")).limit(1);
            if (admins.length) throw new Error("BOOTSTRAP_CLOSED");
            await tx.insert(adminBootstrapClaims).values({ singleton: 1, claimedBy: ctx.user!.id });
            const changed = await tx.update(authUsers).set({ role: "admin" })
              .where(and(eq(authUsers.id, ctx.user!.id), eq(authUsers.role, "user")));
            if (affectedRowsOf(changed) !== 1) throw new Error("BOOTSTRAP_USER_CHANGED");
          });
          return { success: true as const };
        } catch {
          throw new TRPCError({ code: "CONFLICT", message: "Bootstrap is no longer available" });
        }
      }),
  }),
});

export type AppRouter = typeof appRouter;
