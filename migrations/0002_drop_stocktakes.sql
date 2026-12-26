DROP TABLE `audit_items`;--> statement-breakpoint
DROP TABLE `audits`;--> statement-breakpoint
ALTER TABLE `equipment` DROP COLUMN `last_seen_at`;--> statement-breakpoint
DELETE FROM `activity` WHERE `entity_type` = 'audit';
