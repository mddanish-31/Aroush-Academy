DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM "teachers"
    GROUP BY lower("email")
    HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'Cannot enforce unique teacher email while duplicate case-insensitive teachers.email rows exist';
  END IF;
END $$;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "idx_teachers_email_lower" ON "teachers" USING btree (lower("email"));
--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM "assessment_marks" am
    INNER JOIN "assessments" a ON a."id" = am."assessment_id"
    WHERE am."marks" > a."max_marks"
  ) THEN
    RAISE EXCEPTION 'Cannot enforce assessment mark ceiling while existing assessment_marks.marks exceed assessments.max_marks';
  END IF;
END $$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION enforce_assessment_mark_max() RETURNS trigger AS $$
DECLARE
  v_max integer;
BEGIN
  SELECT "max_marks" INTO v_max FROM "assessments" WHERE "id" = NEW."assessment_id";
  IF v_max IS NOT NULL AND NEW."marks" > v_max THEN
    RAISE EXCEPTION 'marks (%) exceed assessment max_marks (%)', NEW."marks", v_max USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "assessment_marks_max_check" ON "assessment_marks";
--> statement-breakpoint
CREATE TRIGGER "assessment_marks_max_check"
  BEFORE INSERT OR UPDATE ON "assessment_marks"
  FOR EACH ROW EXECUTE FUNCTION enforce_assessment_mark_max();
--> statement-breakpoint
CREATE OR REPLACE FUNCTION enforce_assessment_ceiling_update() RETURNS trigger AS $$
BEGIN
  IF NEW."max_marks" < OLD."max_marks" AND EXISTS (
    SELECT 1 FROM "assessment_marks" WHERE "assessment_id" = NEW."id" AND "marks" > NEW."max_marks"
  ) THEN
    RAISE EXCEPTION 'cannot lower max_marks (%) below existing student marks', NEW."max_marks" USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "assessments_max_marks_update_check" ON "assessments";
--> statement-breakpoint
CREATE TRIGGER "assessments_max_marks_update_check"
  BEFORE UPDATE OF "max_marks" ON "assessments"
  FOR EACH ROW EXECUTE FUNCTION enforce_assessment_ceiling_update();
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_audit_logs_category_timestamp" ON "audit_logs" USING btree ("category","timestamp" DESC NULLS LAST);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_audit_logs_performed_by" ON "audit_logs" USING btree ("performed_by_id","timestamp" DESC NULLS LAST);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_login_attempts_ip_created" ON "login_attempts" USING btree ("ip_address","created_at" DESC NULLS LAST);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_login_attempts_cleanup" ON "login_attempts" USING btree ("created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_reset_tokens_user_expires" ON "password_reset_tokens" USING btree ("user_id","expires_at");
