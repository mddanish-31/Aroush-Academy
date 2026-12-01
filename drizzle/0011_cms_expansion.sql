CREATE TABLE IF NOT EXISTS "cms_pages" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "slug" varchar(120) NOT NULL,
  "title" varchar(200) NOT NULL,
  "eyebrow" varchar(120) NOT NULL DEFAULT '',
  "summary" text NOT NULL DEFAULT '',
  "sections" jsonb NOT NULL,
  "seo" jsonb NOT NULL,
  "status" varchar(20) NOT NULL DEFAULT 'published',
  "is_system" boolean NOT NULL DEFAULT false,
  "show_in_nav" boolean NOT NULL DEFAULT false,
  "nav_group_id" varchar(60) NOT NULL DEFAULT 'about',
  "last_updated_label" varchar(80) NOT NULL DEFAULT '',
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "cms_pages_status_valid" CHECK ("status" IN ('draft', 'published'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "idx_cms_pages_slug" ON "cms_pages"("slug");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_cms_pages_status" ON "cms_pages"("status");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "cms_media_assets" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "filename" varchar(255) NOT NULL,
  "alt" varchar(500) NOT NULL DEFAULT '',
  "caption" varchar(500) NOT NULL DEFAULT '',
  "mime_type" varchar(80) NOT NULL,
  "byte_size" integer NOT NULL,
  "width" integer NOT NULL DEFAULT 1200,
  "height" integer NOT NULL DEFAULT 800,
  "folder" varchar(60) NOT NULL DEFAULT 'general',
  "data_base64" text NOT NULL,
  "uploaded_by_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "cms_media_size_positive" CHECK ("byte_size" > 0 AND "byte_size" <= 2097152)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_cms_media_created" ON "cms_media_assets"("created_at" DESC);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "enquiries" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "student_name" varchar(200) NOT NULL,
  "contact_number" varchar(40) NOT NULL,
  "email" varchar(200),
  "target_class" varchar(80) NOT NULL,
  "target_board" varchar(80) NOT NULL,
  "notes" text NOT NULL DEFAULT '',
  "source_page" varchar(120) NOT NULL DEFAULT '/',
  "status" varchar(20) NOT NULL DEFAULT 'new',
  "internal_notes" text NOT NULL DEFAULT '',
  "handled_by_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "handled_by_name" varchar(200),
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "enquiries_status_valid" CHECK ("status" IN ('new', 'contacted', 'pending', 'resolved'))
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_enquiries_status_created" ON "enquiries"("status", "created_at" DESC);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_enquiries_created" ON "enquiries"("created_at" DESC);
