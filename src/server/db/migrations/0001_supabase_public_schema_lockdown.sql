-- Supabase exposes every table in the `public` schema through its auto-generated REST API, which
-- uses the `anon` and `authenticated` roles. This app never uses that API, and these tables hold
-- personal data and password hashes, so deny those roles access:
--   1. enable row-level security on every public table with no policies (anon/authenticated match
--      nothing), and
--   2. revoke their table grants.
-- The app connects as the table owner, which bypasses RLS, so it is unaffected. Plain Postgres
-- (local Docker) has no such roles, so the revokes are skipped there.
--
-- Any table added by a later migration needs the same ENABLE ROW LEVEL SECURITY statement.

DO $$
DECLARE
  r record;
BEGIN
  FOR r IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', r.tablename);
  END LOOP;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON ALL TABLES IN SCHEMA public FROM authenticated';
  END IF;
END $$;
