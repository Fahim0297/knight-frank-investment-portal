-- Keeps audit_events append-only, and documents the security tables.

-- Audit records cannot be deleted, and their content cannot be edited.
-- The only change allowed is clearing user_id / actor_user_id, which
-- Postgres does itself if a user row is ever removed (ON DELETE SET NULL).
CREATE FUNCTION protect_audit_events() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'audit_events is append-only: rows cannot be deleted';
  END IF;
  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.occurred_at IS DISTINCT FROM OLD.occurred_at
     OR NEW.event_type IS DISTINCT FROM OLD.event_type
     OR NEW.ip_address IS DISTINCT FROM OLD.ip_address
     OR NEW.user_agent IS DISTINCT FROM OLD.user_agent
     OR NEW.details IS DISTINCT FROM OLD.details
     OR (NEW.user_id IS DISTINCT FROM OLD.user_id AND NEW.user_id IS NOT NULL)
     OR (NEW.actor_user_id IS DISTINCT FROM OLD.actor_user_id AND NEW.actor_user_id IS NOT NULL) THEN
    RAISE EXCEPTION 'audit_events is append-only: rows cannot be edited';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint

CREATE TRIGGER audit_events_append_only
  BEFORE UPDATE OR DELETE ON "audit_events"
  FOR EACH ROW EXECUTE FUNCTION protect_audit_events();
--> statement-breakpoint

CREATE TRIGGER users_set_updated_at
  BEFORE UPDATE ON "users"
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint

COMMENT ON TABLE "users" IS 'People who can sign in. Created by an admin; there is no public sign-up. Suspend with banned = true rather than deleting.';
COMMENT ON COLUMN "users"."email" IS 'Stored lower-case. Used to sign in.';
COMMENT ON COLUMN "users"."role" IS 'investor = browse opportunities; admin = also manage listings and users.';
COMMENT ON COLUMN "users"."banned" IS 'True when an admin has suspended access. Suspended users cannot sign in and their sessions are ended.';
COMMENT ON TABLE "sessions" IS 'One row per signed-in device. Deleting a row signs that device out immediately.';
COMMENT ON COLUMN "sessions"."token" IS 'Random value stored in the browser''s session cookie (httpOnly, Secure, SameSite=Lax). Never shown in the app.';
COMMENT ON TABLE "accounts" IS 'Sign-in methods. For email and password, provider_id = credential.';
COMMENT ON COLUMN "accounts"."password" IS 'Salted scrypt hash of the password. The password itself is never stored.';
COMMENT ON TABLE "verifications" IS 'Short-lived one-time values used by Better Auth.';
COMMENT ON TABLE "login_throttle" IS 'Failed sign-in counters per email and per IP. Keys are SHA-256 hashes, so emails and IPs are not stored in plain text here.';
COMMENT ON COLUMN "login_throttle"."locked_until" IS 'Sign-in is refused for this email or IP until this time.';
COMMENT ON TABLE "audit_events" IS 'Append-only security log: sign-ins, failures, lockouts, sign-outs and password changes. A trigger blocks edits and deletes.';
COMMENT ON COLUMN "audit_events"."user_id" IS 'The account the event concerns. Null when a sign-in used an email that matches no account.';
COMMENT ON COLUMN "audit_events"."actor_user_id" IS 'Who performed the action, when not the user themselves (for example, an admin resetting a password).';
