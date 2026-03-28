CREATE TABLE `apartments` (
	`id` int AUTO_INCREMENT NOT NULL,
	`investmentUrl` varchar(512) NOT NULL,
	`investmentTitle` varchar(255),
	`number` varchar(64) NOT NULL,
	`areaUsable` int,
	`floor` int,
	`rooms` int,
	`priceTotal` int,
	`pricePerM2` int,
	`priceLowest30days` int,
	`status` varchar(64),
	`url` varchar(512),
	`pdfUrl` varchar(512),
	`gardenArea` int,
	`balconyArea` int,
	`terraceArea` int,
	`loggiaArea` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `apartments_id` PRIMARY KEY(`id`),
	CONSTRAINT `investment_number_idx` UNIQUE(`investmentUrl`,`number`)
);
--> statement-breakpoint
CREATE TABLE `parking_spaces` (
	`id` int AUTO_INCREMENT NOT NULL,
	`investmentUrl` varchar(512) NOT NULL,
	`investmentTitle` varchar(255),
	`number` varchar(64) NOT NULL,
	`priceTotal` int,
	`status` varchar(64),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `parking_spaces_id` PRIMARY KEY(`id`),
	CONSTRAINT `parking_investment_number_idx` UNIQUE(`investmentUrl`,`number`)
);
--> statement-breakpoint
CREATE TABLE `storage_units` (
	`id` int AUTO_INCREMENT NOT NULL,
	`investmentUrl` varchar(512) NOT NULL,
	`investmentTitle` varchar(255),
	`number` varchar(64) NOT NULL,
	`areaUsable` int,
	`priceTotal` int,
	`pricePerM2` int,
	`status` varchar(64),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `storage_units_id` PRIMARY KEY(`id`),
	CONSTRAINT `storage_investment_number_idx` UNIQUE(`investmentUrl`,`number`)
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` int AUTO_INCREMENT NOT NULL,
	`openId` varchar(64) NOT NULL,
	`name` text,
	`email` varchar(320),
	`loginMethod` varchar(64),
	`role` enum('user','admin') NOT NULL DEFAULT 'user',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	`lastSignedIn` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `users_id` PRIMARY KEY(`id`),
	CONSTRAINT `users_openId_unique` UNIQUE(`openId`)
);
