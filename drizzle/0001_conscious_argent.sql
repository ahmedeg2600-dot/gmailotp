CREATE TABLE `wallet_ledger` (
	`id` int AUTO_INCREMENT NOT NULL,
	`walletId` int NOT NULL,
	`topupId` int,
	`amountUsd` decimal(12,2) NOT NULL,
	`entryType` enum('topup_credit','purchase_debit','supplier_refund_credit','adjustment') NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `wallet_ledger_id` PRIMARY KEY(`id`),
	CONSTRAINT `wallet_ledger_topup_uq` UNIQUE(`topupId`)
);
--> statement-breakpoint
CREATE TABLE `wallet_topups` (
	`id` int AUTO_INCREMENT NOT NULL,
	`walletId` int NOT NULL,
	`paymentId` varchar(128),
	`expectedUsd` decimal(12,2) NOT NULL,
	`creditedUsd` decimal(12,2),
	`status` enum('creating','pending','paid','failed','expired') NOT NULL DEFAULT 'creating',
	`checkoutUrl` text,
	`paidCoin` varchar(32),
	`txid` varchar(160),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`settledAt` timestamp,
	CONSTRAINT `wallet_topups_id` PRIMARY KEY(`id`),
	CONSTRAINT `wallet_topups_paymentId_unique` UNIQUE(`paymentId`),
	CONSTRAINT `wallet_topups_txid_uq` UNIQUE(`txid`)
);
--> statement-breakpoint
CREATE TABLE `wallets` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`currency` varchar(3) NOT NULL DEFAULT 'USD',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `wallets_id` PRIMARY KEY(`id`),
	CONSTRAINT `wallets_user_currency_uq` UNIQUE(`userId`,`currency`)
);
--> statement-breakpoint
ALTER TABLE `wallet_ledger` ADD CONSTRAINT `wallet_ledger_walletId_wallets_id_fk` FOREIGN KEY (`walletId`) REFERENCES `wallets`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `wallet_ledger` ADD CONSTRAINT `wallet_ledger_topupId_wallet_topups_id_fk` FOREIGN KEY (`topupId`) REFERENCES `wallet_topups`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `wallet_topups` ADD CONSTRAINT `wallet_topups_walletId_wallets_id_fk` FOREIGN KEY (`walletId`) REFERENCES `wallets`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `wallets` ADD CONSTRAINT `wallets_userId_users_id_fk` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;