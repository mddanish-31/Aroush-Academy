ALTER TABLE "academic_posts" ADD COLUMN IF NOT EXISTS "status" varchar(20) NOT NULL DEFAULT 'published';
--> statement-breakpoint
ALTER TABLE "academic_posts" ADD COLUMN IF NOT EXISTS "resource_type" varchar(60) NOT NULL DEFAULT 'PDF Notes';
--> statement-breakpoint
ALTER TABLE "academic_posts" ADD COLUMN IF NOT EXISTS "file_name" varchar(255);
--> statement-breakpoint
ALTER TABLE "academic_posts" ADD COLUMN IF NOT EXISTS "mime_type" varchar(120);
--> statement-breakpoint
ALTER TABLE "academic_posts" ADD COLUMN IF NOT EXISTS "file_size_bytes" integer;
--> statement-breakpoint
ALTER TABLE "academic_posts" ADD COLUMN IF NOT EXISTS "storage_key" varchar(255);
--> statement-breakpoint
ALTER TABLE "academic_posts" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone NOT NULL DEFAULT now();
--> statement-breakpoint
ALTER TABLE "academic_posts" ADD COLUMN IF NOT EXISTS "deleted_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "academic_posts" DROP CONSTRAINT IF EXISTS "academic_posts_status";
--> statement-breakpoint
ALTER TABLE "academic_posts" ADD CONSTRAINT "academic_posts_status" CHECK ("academic_posts"."status" in ('draft', 'published'));
--> statement-breakpoint
ALTER TABLE "academic_posts" DROP CONSTRAINT IF EXISTS "academic_posts_file_size";
--> statement-breakpoint
ALTER TABLE "academic_posts" ADD CONSTRAINT "academic_posts_file_size" CHECK ("academic_posts"."file_size_bytes" IS NULL OR ("academic_posts"."file_size_bytes" > 0 AND "academic_posts"."file_size_bytes" <= 15728640));
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "homework_submissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"post_id" uuid NOT NULL,
	"student_id" uuid NOT NULL,
	"answer_text" text DEFAULT '' NOT NULL,
	"file_name" varchar(255),
	"mime_type" varchar(120),
	"file_size_bytes" integer,
	"storage_key" varchar(255),
	"status" varchar(20) DEFAULT 'submitted' NOT NULL,
	"feedback" text,
	"reviewed_by_id" uuid,
	"submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"reviewed_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "homework_submissions_status" CHECK ("homework_submissions"."status" in ('submitted', 'reviewed')),
	CONSTRAINT "homework_submissions_file_size" CHECK ("homework_submissions"."file_size_bytes" IS NULL OR ("homework_submissions"."file_size_bytes" > 0 AND "homework_submissions"."file_size_bytes" <= 15728640))
);
--> statement-breakpoint
ALTER TABLE "homework_submissions" ADD CONSTRAINT "homework_submissions_post_id_academic_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."academic_posts"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "homework_submissions" ADD CONSTRAINT "homework_submissions_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "homework_submissions" ADD CONSTRAINT "homework_submissions_reviewed_by_id_users_id_fk" FOREIGN KEY ("reviewed_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "idx_homework_submission_post_student" ON "homework_submissions" USING btree ("post_id","student_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_homework_submission_student" ON "homework_submissions" USING btree ("student_id","submitted_at" DESC NULLS LAST);
