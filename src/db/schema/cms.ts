import { sql } from "drizzle-orm";
import { boolean, check, index, integer, jsonb, pgTable, text, timestamp, uniqueIndex, uuid, varchar } from "drizzle-orm/pg-core";
import { users } from "./identity";

export const cms_documents = pgTable(
  "cms_documents",
  {
    key: varchar("key", { length: 40 }).primaryKey(),
    draft: jsonb("draft").notNull(),
    published: jsonb("published").notNull(),
    version: integer("version").notNull().default(1),
    published_version: integer("published_version").notNull().default(1),
    updated_at: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      "cms_documents_version_positive",
      sql`${table.version} > 0 AND ${table.published_version} > 0 AND ${table.published_version} <= ${table.version}`
    ),
  ]
);

export const cms_revisions = pgTable(
  "cms_revisions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    document_key: varchar("document_key", { length: 40 }).notNull().references(() => cms_documents.key),
    version: integer("version").notNull(),
    action: varchar("action", { length: 20 }).notNull(),
    snapshot: jsonb("snapshot").notNull(),
    performed_by_id: uuid("performed_by_id").notNull().references(() => users.id),
    created_at: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("cms_revisions_action_valid", sql`${table.action} IN ('save', 'publish', 'rollback')`),
    index("idx_cms_revisions_document_created").on(table.document_key, table.created_at.desc()),
  ]
);

export const cms_pages = pgTable(
  "cms_pages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: varchar("slug", { length: 120 }).notNull(),
    title: varchar("title", { length: 200 }).notNull(),
    eyebrow: varchar("eyebrow", { length: 120 }).notNull().default(""),
    summary: text("summary").notNull().default(""),
    sections: jsonb("sections").notNull(),
    seo: jsonb("seo").notNull(),
    status: varchar("status", { length: 20 }).notNull().default("published"),
    is_system: boolean("is_system").notNull().default(false),
    show_in_nav: boolean("show_in_nav").notNull().default(false),
    nav_group_id: varchar("nav_group_id", { length: 60 }).notNull().default("about"),
    last_updated_label: varchar("last_updated_label", { length: 80 }).notNull().default(""),
    created_at: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updated_at: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("cms_pages_status_valid", sql`${table.status} IN ('draft', 'published')`),
    uniqueIndex("idx_cms_pages_slug").on(table.slug),
    index("idx_cms_pages_status").on(table.status),
  ]
);

export const cms_media_assets = pgTable(
  "cms_media_assets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    filename: varchar("filename", { length: 255 }).notNull(),
    alt: varchar("alt", { length: 500 }).notNull().default(""),
    caption: varchar("caption", { length: 500 }).notNull().default(""),
    mime_type: varchar("mime_type", { length: 80 }).notNull(),
    byte_size: integer("byte_size").notNull(),
    width: integer("width").notNull().default(1200),
    height: integer("height").notNull().default(800),
    folder: varchar("folder", { length: 60 }).notNull().default("general"),
    data_base64: text("data_base64").notNull(),
    uploaded_by_id: uuid("uploaded_by_id").references(() => users.id, { onDelete: "set null" }),
    created_at: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("cms_media_size_positive", sql`${table.byte_size} > 0 AND ${table.byte_size} <= 2097152`),
    index("idx_cms_media_created").on(table.created_at.desc()),
  ]
);

export const enquiries = pgTable(
  "enquiries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    student_name: varchar("student_name", { length: 200 }).notNull(),
    contact_number: varchar("contact_number", { length: 40 }).notNull(),
    email: varchar("email", { length: 200 }),
    target_class: varchar("target_class", { length: 80 }).notNull(),
    target_board: varchar("target_board", { length: 80 }).notNull(),
    notes: text("notes").notNull().default(""),
    source_page: varchar("source_page", { length: 120 }).notNull().default("/"),
    status: varchar("status", { length: 20 }).notNull().default("new"),
    internal_notes: text("internal_notes").notNull().default(""),
    handled_by_id: uuid("handled_by_id").references(() => users.id, { onDelete: "set null" }),
    handled_by_name: varchar("handled_by_name", { length: 200 }),
    created_at: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updated_at: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      "enquiries_status_valid",
      sql`${table.status} IN ('new', 'contacted', 'follow_up', 'enrolled', 'closed')`
    ),
    index("idx_enquiries_status_created").on(table.status, table.created_at.desc()),
    index("idx_enquiries_created").on(table.created_at.desc()),
  ]
);
