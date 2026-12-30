import { boolean, decimal, int, mysqlEnum, mysqlTable, text, timestamp, uniqueIndex, varchar, index } from "drizzle-orm/mysql-core";

/** Legacy platform identities retained for compatibility; no longer used for customer login. */
export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  teamRole: varchar("teamRole", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});
export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

/** Better Auth local accounts. Role is server-controlled and defaults to user. */
export const authUsers = mysqlTable("auth_users", {
  id: varchar("id", { length: 191 }).primaryKey(),
  name: text("name").notNull(),
  email: varchar("email", { length: 320 }).notNull().unique(),
  emailVerified: boolean("email_verified").default(false).notNull(),
  image: text("image"),
  username: varchar("username", { length: 64 }).unique(),
  displayUsername: varchar("display_username", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
});
export const authSessions = mysqlTable("auth_sessions", {
  id: varchar("id", { length: 191 }).primaryKey(),
  expiresAt: timestamp("expires_at").notNull(),
  token: varchar("token", { length: 255 }).notNull().unique(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
  ipAddress: varchar("ip_address", { length: 255 }),
  userAgent: text("user_agent"),
  userId: varchar("user_id", { length: 191 }).notNull().references(() => authUsers.id, { onDelete: "cascade" }),
}, table => [index("auth_sessions_user_idx").on(table.userId)]);
export const authAccounts = mysqlTable("auth_accounts", {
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
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
}, table => [index("auth_accounts_user_idx").on(table.userId)]);
export const authVerifications = mysqlTable("auth_verifications", {
  id: varchar("id", { length: 191 }).primaryKey(),
  identifier: varchar("identifier", { length: 255 }).notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
}, table => [index("auth_verifications_identifier_idx").on(table.identifier)]);

export const wallets = mysqlTable("wallets", {
  id: int("id").autoincrement().primaryKey(),
  userId: varchar("userId", { length: 191 }).notNull().references(() => authUsers.id),
  currency: varchar("currency", { length: 3 }).default("USD").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, table => [uniqueIndex("wallets_user_currency_uq").on(table.userId, table.currency)]);
export const walletTopups = mysqlTable("wallet_topups", {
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
  settledAt: timestamp("settledAt"),
}, table => [uniqueIndex("wallet_topups_txid_uq").on(table.txid)]);
export const walletLedger = mysqlTable("wallet_ledger", {
  id: int("id").autoincrement().primaryKey(),
  walletId: int("walletId").notNull().references(() => wallets.id),
  topupId: int("topupId").references(() => walletTopups.id),
  amountUsd: decimal("amountUsd", { precision: 12, scale: 2 }).notNull(),
  entryType: mysqlEnum("entryType", ["topup_credit", "purchase_debit", "supplier_refund_credit", "adjustment"]).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, table => [uniqueIndex("wallet_ledger_topup_uq").on(table.topupId)]);

export const adminBootstrapClaims = mysqlTable("admin_bootstrap_claims", {
  singleton: int("singleton").primaryKey(),
  claimedBy: varchar("claimed_by", { length: 191 }).notNull().references(() => authUsers.id),
  claimedAt: timestamp("claimed_at").defaultNow().notNull(),
});
export const adminResetTokens = mysqlTable("admin_reset_tokens", {
  id: varchar("id", { length: 191 }).primaryKey(),
  userId: varchar("user_id", { length: 191 }).notNull().references(() => authUsers.id),
  tokenHash: varchar("token_hash", { length: 64 }).notNull().unique(),
  validationBasis: text("validation_basis").notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  consumedAt: timestamp("consumed_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

/** One optional preview-only percentage discount per local account. */
export const userDiscounts = mysqlTable("user_discounts", {
  userId: varchar("user_id", { length: 191 }).primaryKey().references(() => authUsers.id, { onDelete: "cascade" }),
  percent: decimal("percent", { precision: 5, scale: 2 }).notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
});

/** Contact submissions intentionally contain no email or reply-status field. */
export const supportMessages = mysqlTable("support_messages", {
  id: int("id").autoincrement().primaryKey(),
  userId: varchar("user_id", { length: 191 }).references(() => authUsers.id, { onDelete: "set null" }),
  username: varchar("username", { length: 64 }).notNull(),
  problem: text("problem").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, table => [index("support_messages_user_idx").on(table.userId), index("support_messages_created_idx").on(table.createdAt)]);
