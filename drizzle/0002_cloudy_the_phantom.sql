CREATE TABLE `parking_spaces` (
	`id` int AUTO_INCREMENT NOT NULL,
	`investmentUrl` varchar(512) NOT NULL,
	`investmentTitle` varchar(255),
	`number` varchar(64) NOT NULL,
	`priceTotal` int,
	`status` varchar(64),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `parking_spaces_id` PRIMARY KEY(`id`)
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
	CONSTRAINT `storage_units_id` PRIMARY KEY(`id`)
);
