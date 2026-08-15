CREATE TABLE `account` (
	`id` text PRIMARY KEY NOT NULL,
	`accountId` text NOT NULL,
	`providerId` text NOT NULL,
	`userId` text NOT NULL,
	`accessToken` text,
	`refreshToken` text,
	`idToken` text,
	`accessTokenExpiresAt` integer,
	`refreshTokenExpiresAt` integer,
	`scope` text,
	`password` text,
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL,
	FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_account_user` ON `account` (`userId`);--> statement-breakpoint
CREATE UNIQUE INDEX `account_provider_unique` ON `account` (`providerId`,`accountId`);--> statement-breakpoint
CREATE TABLE `chat_messages` (
	`id` text PRIMARY KEY NOT NULL,
	`event_id` text NOT NULL,
	`sender_member_id` text NOT NULL,
	`client_message_id` text NOT NULL,
	`body` text NOT NULL,
	`kind` text DEFAULT 'user' NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`edited_at` integer,
	`deleted_at` integer,
	FOREIGN KEY (`event_id`) REFERENCES `events`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`sender_member_id`) REFERENCES `event_members`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "chat_body_length" CHECK(length("chat_messages"."body") BETWEEN 1 AND 2000)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `chat_client_message_unique` ON `chat_messages` (`event_id`,`sender_member_id`,`client_message_id`);--> statement-breakpoint
CREATE INDEX `idx_chat_event_created` ON `chat_messages` (`event_id`,`created_at`,`id`);--> statement-breakpoint
CREATE TABLE `debt_obligations` (
	`id` text PRIMARY KEY NOT NULL,
	`book_id` text NOT NULL,
	`debtor_participant_id` text NOT NULL,
	`creditor_participant_id` text NOT NULL,
	`original_minor` integer NOT NULL,
	`outstanding_minor` integer NOT NULL,
	`currency` text DEFAULT 'EUR' NOT NULL,
	`status` text DEFAULT 'open' NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`settled_at` integer,
	FOREIGN KEY (`book_id`) REFERENCES `finance_books`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`debtor_participant_id`) REFERENCES `finance_participants`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`creditor_participant_id`) REFERENCES `finance_participants`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "debt_parties_distinct" CHECK("debt_obligations"."debtor_participant_id" <> "debt_obligations"."creditor_participant_id"),
	CONSTRAINT "debt_outstanding_valid" CHECK("debt_obligations"."outstanding_minor" >= 0 AND "debt_obligations"."outstanding_minor" <= "debt_obligations"."original_minor")
);
--> statement-breakpoint
CREATE UNIQUE INDEX `debt_pair_book_unique` ON `debt_obligations` (`book_id`,`debtor_participant_id`,`creditor_participant_id`);--> statement-breakpoint
CREATE INDEX `idx_debt_debtor_status` ON `debt_obligations` (`debtor_participant_id`,`status`);--> statement-breakpoint
CREATE INDEX `idx_debt_creditor_status` ON `debt_obligations` (`creditor_participant_id`,`status`);--> statement-breakpoint
CREATE TABLE `debt_reminders` (
	`id` text PRIMARY KEY NOT NULL,
	`obligation_id` text NOT NULL,
	`requested_by_user_id` text NOT NULL,
	`recipient_user_id` text NOT NULL,
	`cooldown_bucket` text NOT NULL,
	`email_status` text DEFAULT 'not_requested' NOT NULL,
	`requested_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`obligation_id`) REFERENCES `debt_obligations`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`requested_by_user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`recipient_user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `debt_reminder_cooldown_unique` ON `debt_reminders` (`obligation_id`,`requested_by_user_id`,`cooldown_bucket`);--> statement-breakpoint
CREATE INDEX `idx_debt_reminder_recipient` ON `debt_reminders` (`recipient_user_id`,`requested_at`);--> statement-breakpoint
CREATE TABLE `event_invites` (
	`id` text PRIMARY KEY NOT NULL,
	`event_id` text NOT NULL,
	`created_by_member_id` text NOT NULL,
	`token_hash` text NOT NULL,
	`expires_at` integer,
	`max_uses` integer,
	`use_count` integer DEFAULT 0 NOT NULL,
	`revoked_at` integer,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`event_id`) REFERENCES `events`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`created_by_member_id`) REFERENCES `event_members`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `event_invite_token_unique` ON `event_invites` (`token_hash`);--> statement-breakpoint
CREATE INDEX `idx_event_invites_active` ON `event_invites` (`event_id`,`revoked_at`,`expires_at`);--> statement-breakpoint
CREATE TABLE `event_members` (
	`id` text PRIMARY KEY NOT NULL,
	`event_id` text NOT NULL,
	`user_id` text NOT NULL,
	`role` text DEFAULT 'participant' NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`requested_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`joined_at` integer,
	`approved_at` integer,
	FOREIGN KEY (`event_id`) REFERENCES `events`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `event_member_user_unique` ON `event_members` (`event_id`,`user_id`);--> statement-breakpoint
CREATE INDEX `idx_event_members_event_status` ON `event_members` (`event_id`,`status`,`role`);--> statement-breakpoint
CREATE INDEX `idx_event_members_user_status` ON `event_members` (`user_id`,`status`);--> statement-breakpoint
CREATE TABLE `event_modules` (
	`id` text PRIMARY KEY NOT NULL,
	`event_id` text NOT NULL,
	`created_by_member_id` text NOT NULL,
	`template_slug` text,
	`title` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`icon` text DEFAULT 'list' NOT NULL,
	`mode` text NOT NULL,
	`config_json` text DEFAULT '{}' NOT NULL,
	`status` text DEFAULT 'open' NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`event_id`) REFERENCES `events`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`created_by_member_id`) REFERENCES `event_members`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `idx_modules_event_status` ON `event_modules` (`event_id`,`status`,`sort_order`);--> statement-breakpoint
CREATE TABLE `event_photos` (
	`id` text PRIMARY KEY NOT NULL,
	`event_id` text NOT NULL,
	`asset_id` text NOT NULL,
	`uploader_member_id` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`event_id`) REFERENCES `events`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`asset_id`) REFERENCES `media_assets`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`uploader_member_id`) REFERENCES `event_members`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `event_photo_asset_unique` ON `event_photos` (`asset_id`);--> statement-breakpoint
CREATE INDEX `idx_event_photos_created` ON `event_photos` (`event_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `event_tasks` (
	`id` text PRIMARY KEY NOT NULL,
	`event_id` text NOT NULL,
	`created_by_member_id` text NOT NULL,
	`title` text NOT NULL,
	`status` text DEFAULT 'open' NOT NULL,
	`assignee_limit` integer DEFAULT 1 NOT NULL,
	`due_at` integer,
	`completed_at` integer,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`event_id`) REFERENCES `events`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`created_by_member_id`) REFERENCES `event_members`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `idx_tasks_event_status_due` ON `event_tasks` (`event_id`,`status`,`due_at`);--> statement-breakpoint
CREATE TABLE `events` (
	`id` text PRIMARY KEY NOT NULL,
	`finance_book_id` text NOT NULL,
	`creator_user_id` text NOT NULL,
	`title` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`starts_at` integer NOT NULL,
	`ends_at` integer NOT NULL,
	`timezone` text DEFAULT 'Europe/Brussels' NOT NULL,
	`place_label` text,
	`address_ciphertext` text,
	`address_iv` text,
	`join_policy` text DEFAULT 'approval' NOT NULL,
	`delete_delay_hours` integer DEFAULT 24 NOT NULL,
	`purge_at` integer NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`finance_book_id`) REFERENCES `finance_books`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`creator_user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "event_times_valid" CHECK("events"."ends_at" > "events"."starts_at"),
	CONSTRAINT "event_delete_delay_valid" CHECK("events"."delete_delay_hours" IN (0, 24, 48))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `event_finance_book_unique` ON `events` (`finance_book_id`);--> statement-breakpoint
CREATE INDEX `idx_events_purge` ON `events` (`status`,`purge_at`);--> statement-breakpoint
CREATE INDEX `idx_events_creator_start` ON `events` (`creator_user_id`,`starts_at`);--> statement-breakpoint
CREATE TABLE `expense_payers` (
	`expense_id` text NOT NULL,
	`participant_id` text NOT NULL,
	`paid_minor` integer NOT NULL,
	PRIMARY KEY(`expense_id`, `participant_id`),
	FOREIGN KEY (`expense_id`) REFERENCES `expenses`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`participant_id`) REFERENCES `finance_participants`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "expense_payer_amount_positive" CHECK("expense_payers"."paid_minor" > 0)
);
--> statement-breakpoint
CREATE INDEX `idx_expense_payers_participant` ON `expense_payers` (`participant_id`);--> statement-breakpoint
CREATE TABLE `expense_shares` (
	`expense_id` text NOT NULL,
	`participant_id` text NOT NULL,
	`input_units` integer DEFAULT 1 NOT NULL,
	`owed_minor` integer NOT NULL,
	PRIMARY KEY(`expense_id`, `participant_id`),
	FOREIGN KEY (`expense_id`) REFERENCES `expenses`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`participant_id`) REFERENCES `finance_participants`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "expense_share_nonnegative" CHECK("expense_shares"."owed_minor" >= 0)
);
--> statement-breakpoint
CREATE INDEX `idx_expense_shares_participant` ON `expense_shares` (`participant_id`);--> statement-breakpoint
CREATE TABLE `expenses` (
	`id` text PRIMARY KEY NOT NULL,
	`book_id` text NOT NULL,
	`created_by_participant_id` text NOT NULL,
	`description` text NOT NULL,
	`category` text DEFAULT 'other' NOT NULL,
	`amount_minor` integer NOT NULL,
	`split_method` text DEFAULT 'equal' NOT NULL,
	`spent_at` integer NOT NULL,
	`status` text DEFAULT 'posted' NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`book_id`) REFERENCES `finance_books`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`created_by_participant_id`) REFERENCES `finance_participants`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "expense_amount_positive" CHECK("expenses"."amount_minor" > 0)
);
--> statement-breakpoint
CREATE INDEX `idx_expenses_book_status_spent` ON `expenses` (`book_id`,`status`,`spent_at`);--> statement-breakpoint
CREATE TABLE `finance_books` (
	`id` text PRIMARY KEY NOT NULL,
	`source_event_id` text NOT NULL,
	`event_title_snapshot` text NOT NULL,
	`currency` text DEFAULT 'EUR' NOT NULL,
	`status` text DEFAULT 'open' NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`locked_at` integer,
	`settled_at` integer,
	`retention_until` integer
);
--> statement-breakpoint
CREATE UNIQUE INDEX `finance_book_event_unique` ON `finance_books` (`source_event_id`);--> statement-breakpoint
CREATE TABLE `finance_participants` (
	`id` text PRIMARY KEY NOT NULL,
	`book_id` text NOT NULL,
	`user_id` text NOT NULL,
	`display_name_snapshot` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`book_id`) REFERENCES `finance_books`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `finance_participant_user_unique` ON `finance_participants` (`book_id`,`user_id`);--> statement-breakpoint
CREATE INDEX `idx_finance_participant_user` ON `finance_participants` (`user_id`,`book_id`);--> statement-breakpoint
CREATE TABLE `media_assets` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_user_id` text NOT NULL,
	`purpose` text NOT NULL,
	`r2_key` text NOT NULL,
	`mime_type` text NOT NULL,
	`size_bytes` integer NOT NULL,
	`status` text DEFAULT 'uploading' NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`delete_after` integer,
	FOREIGN KEY (`owner_user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "media_size_positive" CHECK("media_assets"."size_bytes" > 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `media_assets_r2_key_unique` ON `media_assets` (`r2_key`);--> statement-breakpoint
CREATE INDEX `idx_media_owner` ON `media_assets` (`owner_user_id`);--> statement-breakpoint
CREATE INDEX `idx_media_cleanup` ON `media_assets` (`status`,`delete_after`);--> statement-breakpoint
CREATE TABLE `module_items` (
	`id` text PRIMARY KEY NOT NULL,
	`module_id` text NOT NULL,
	`created_by_member_id` text NOT NULL,
	`title` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`capacity` integer,
	`metadata_json` text DEFAULT '{}' NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`module_id`) REFERENCES `event_modules`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`created_by_member_id`) REFERENCES `event_members`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "module_item_capacity_valid" CHECK("module_items"."capacity" IS NULL OR "module_items"."capacity" >= 0)
);
--> statement-breakpoint
CREATE INDEX `idx_module_items_order` ON `module_items` (`module_id`,`sort_order`);--> statement-breakpoint
CREATE TABLE `module_selections` (
	`id` text PRIMARY KEY NOT NULL,
	`item_id` text NOT NULL,
	`member_id` text NOT NULL,
	`quantity` integer DEFAULT 1 NOT NULL,
	`note` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`item_id`) REFERENCES `module_items`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`member_id`) REFERENCES `event_members`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "module_selection_quantity_positive" CHECK("module_selections"."quantity" > 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `module_selection_member_unique` ON `module_selections` (`item_id`,`member_id`);--> statement-breakpoint
CREATE INDEX `idx_module_selections_member` ON `module_selections` (`member_id`);--> statement-breakpoint
CREATE TABLE `notification_preferences` (
	`user_id` text PRIMARY KEY NOT NULL,
	`event_email_enabled` integer DEFAULT true NOT NULL,
	`debt_email_enabled` integer DEFAULT true NOT NULL,
	`reminder_cooldown_hours` integer DEFAULT 72 NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `profile_addresses` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`label` text DEFAULT 'Maison' NOT NULL,
	`address_ciphertext` text NOT NULL,
	`address_iv` text NOT NULL,
	`country_code` text DEFAULT 'BE' NOT NULL,
	`is_default` integer DEFAULT false NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_profile_address_user` ON `profile_addresses` (`user_id`);--> statement-breakpoint
CREATE TABLE `profiles` (
	`user_id` text PRIMARY KEY NOT NULL,
	`display_name` text NOT NULL,
	`avatar_asset_id` text,
	`locale` text DEFAULT 'fr-BE' NOT NULL,
	`iban_ciphertext` text,
	`iban_iv` text,
	`iban_last4` text,
	`iban_country` text,
	`bank_holder_ciphertext` text,
	`bank_holder_iv` text,
	`encryption_key_version` integer DEFAULT 1 NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`avatar_asset_id`) REFERENCES `media_assets`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE TABLE `reimbursements` (
	`id` text PRIMARY KEY NOT NULL,
	`obligation_id` text NOT NULL,
	`initiated_by_participant_id` text NOT NULL,
	`amount_minor` integer NOT NULL,
	`status` text DEFAULT 'initiated' NOT NULL,
	`payment_reference` text NOT NULL,
	`client_request_id` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`marked_paid_at` integer,
	`confirmed_at` integer,
	FOREIGN KEY (`obligation_id`) REFERENCES `debt_obligations`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`initiated_by_participant_id`) REFERENCES `finance_participants`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "reimbursement_amount_positive" CHECK("reimbursements"."amount_minor" > 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `reimbursement_client_request_unique` ON `reimbursements` (`client_request_id`);--> statement-breakpoint
CREATE INDEX `idx_reimbursement_obligation_status` ON `reimbursements` (`obligation_id`,`status`,`created_at`);--> statement-breakpoint
CREATE TABLE `session` (
	`id` text PRIMARY KEY NOT NULL,
	`expiresAt` integer NOT NULL,
	`token` text NOT NULL,
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL,
	`ipAddress` text,
	`userAgent` text,
	`userId` text NOT NULL,
	FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `session_token_unique` ON `session` (`token`);--> statement-breakpoint
CREATE INDEX `idx_session_user_expires` ON `session` (`userId`,`expiresAt`);--> statement-breakpoint
CREATE TABLE `task_assignments` (
	`task_id` text NOT NULL,
	`member_id` text NOT NULL,
	`status` text DEFAULT 'claimed' NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	PRIMARY KEY(`task_id`, `member_id`),
	FOREIGN KEY (`task_id`) REFERENCES `event_tasks`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`member_id`) REFERENCES `event_members`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_task_assignments_member` ON `task_assignments` (`member_id`,`status`);--> statement-breakpoint
CREATE TABLE `user` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`emailVerified` integer DEFAULT false NOT NULL,
	`image` text,
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `user_email_unique` ON `user` (`email`);--> statement-breakpoint
CREATE TABLE `verification` (
	`id` text PRIMARY KEY NOT NULL,
	`identifier` text NOT NULL,
	`value` text NOT NULL,
	`expiresAt` integer NOT NULL,
	`createdAt` integer,
	`updatedAt` integer
);
--> statement-breakpoint
CREATE INDEX `idx_verification_identifier` ON `verification` (`identifier`);--> statement-breakpoint
CREATE INDEX `idx_verification_expires` ON `verification` (`expiresAt`);--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS block_expenses_on_closed_book
BEFORE INSERT ON expenses
WHEN COALESCE((SELECT status FROM finance_books WHERE id = NEW.book_id), 'locked') <> 'open'
  OR COALESCE((SELECT ends_at FROM events WHERE finance_book_id = NEW.book_id), 0) <= (unixepoch() * 1000)
BEGIN
  SELECT RAISE(ABORT, 'finance book is closed');
END;
