ALTER TABLE "enquiries" DROP CONSTRAINT IF EXISTS "enquiries_status_valid";
--> statement-breakpoint
UPDATE "enquiries" SET "status" = 'follow_up' WHERE "status" = 'pending';
--> statement-breakpoint
UPDATE "enquiries" SET "status" = 'closed' WHERE "status" = 'resolved';
--> statement-breakpoint
ALTER TABLE "enquiries" ADD CONSTRAINT "enquiries_status_valid" CHECK ("status" IN ('new', 'contacted', 'follow_up', 'enrolled', 'closed'));
