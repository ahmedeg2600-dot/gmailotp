CREATE TABLE `support_messages` (
	`id` int AUTO_INCREMENT NOT NULL,
	`user_id` varchar(191),
	`username` varchar(64) NOT NULL,
	`problem` text NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `support_messages_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `user_discounts` (
	`user_id` varchar(191) NOT NULL,
	`percent` decimal(5,2) NOT NULL,
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `user_discounts_user_id` PRIMARY KEY(`user_id`)
);
--> statement-breakpoint
ALTER TABLE `support_messages` ADD CONSTRAINT `support_messages_user_id_auth_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `auth_users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `user_discounts` ADD CONSTRAINT `user_discounts_user_id_auth_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `auth_users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `support_messages_user_idx` ON `support_messages` (`user_id`);--> statement-breakpoint
CREATE INDEX `support_messages_created_idx` ON `support_messages` (`created_at`);