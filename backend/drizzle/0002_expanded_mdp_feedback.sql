CREATE TABLE `enrolments` (
	`user_id` integer PRIMARY KEY NOT NULL,
	`programme_id` text NOT NULL,
	`residential` integer DEFAULT 0 NOT NULL,
	`dining` integer DEFAULT 1 NOT NULL,
	`approval` text DEFAULT 'Pending approval' NOT NULL,
	`details_locked` integer DEFAULT 0 NOT NULL,
	`email` text DEFAULT '' NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`programme_id`) REFERENCES `programmes`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `feedback_entries` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` integer NOT NULL,
	`programme_id` text NOT NULL,
	`area` text NOT NULL,
	`day` text NOT NULL,
	`session_key` text DEFAULT '' NOT NULL,
	`overall` integer NOT NULL,
	`ratings` text NOT NULL,
	`questions` text NOT NULL,
	`highlights` text DEFAULT '[]' NOT NULL,
	`comment` text DEFAULT '' NOT NULL,
	`survey_version` integer NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`programme_id`) REFERENCES `programmes`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `feedback_area_daily` ON `feedback_entries` (`user_id`,`day`,`area`,`session_key`);--> statement-breakpoint
CREATE TABLE `request_messages` (
	`id` integer PRIMARY KEY NOT NULL,
	`complaint_id` text NOT NULL,
	`user_id` integer NOT NULL,
	`message` text NOT NULL,
	`internal` integer DEFAULT 0 NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`complaint_id`) REFERENCES `complaints`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `programme_sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`programme_id` text NOT NULL,
	`title` text NOT NULL,
	`faculty` text DEFAULT '' NOT NULL,
	`date` text NOT NULL,
	FOREIGN KEY (`programme_id`) REFERENCES `programmes`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `programmes` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`start_date` text NOT NULL,
	`end_date` text NOT NULL,
	`surveys` text NOT NULL,
	`survey_version` integer DEFAULT 1 NOT NULL,
	`active` integer DEFAULT 1 NOT NULL
);
--> statement-breakpoint
ALTER TABLE `complaints` ADD `area` text DEFAULT 'accommodation' NOT NULL;--> statement-breakpoint
ALTER TABLE `complaints` ADD `programme_id` text REFERENCES programmes(id);--> statement-breakpoint
ALTER TABLE `complaints` ADD `expected_date` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `complaints` ADD `reopen_requested` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `notifications` ADD `target` text DEFAULT '' NOT NULL;