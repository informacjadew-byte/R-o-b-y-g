ALTER TABLE `apartments` ADD CONSTRAINT `investment_number_idx` UNIQUE(`investmentUrl`,`number`);--> statement-breakpoint
ALTER TABLE `parking_spaces` ADD CONSTRAINT `parking_investment_number_idx` UNIQUE(`investmentUrl`,`number`);--> statement-breakpoint
ALTER TABLE `storage_units` ADD CONSTRAINT `storage_investment_number_idx` UNIQUE(`investmentUrl`,`number`);