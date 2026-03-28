CREATE TABLE `email_reports` (
	`id` int AUTO_INCREMENT NOT NULL,
	`investmentId` int NOT NULL,
	`recipientEmail` varchar(320) NOT NULL,
	`excelFileKey` varchar(512) NOT NULL,
	`excelFileUrl` varchar(512) NOT NULL,
	`status` enum('pending','sent','failed') NOT NULL DEFAULT 'pending',
	`errorMessage` text,
	`generatedAt` timestamp NOT NULL DEFAULT (now()),
	`sentAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `email_reports_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `saved_investments` ADD `isScheduled` boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `saved_investments` ADD `scheduledTime` varchar(5) DEFAULT '06:00';--> statement-breakpoint
ALTER TABLE `saved_investments` ADD `recipientEmail` varchar(320);