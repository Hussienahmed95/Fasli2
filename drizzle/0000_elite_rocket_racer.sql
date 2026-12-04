CREATE TABLE `members` (
	`team` text NOT NULL,
	`person` text NOT NULL,
	`name` text NOT NULL,
	PRIMARY KEY(`team`, `person`)
);
--> statement-breakpoint
CREATE TABLE `teams` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`owner` text NOT NULL,
	`invite` text NOT NULL,
	`data` text NOT NULL,
	`version` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `teams_invite_unique` ON `teams` (`invite`);