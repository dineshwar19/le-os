import type { PoolConfig } from "pg";

export const LOCAL_DATABASE_URL = "postgresql://learning_os:local_dev_password@localhost:5432/learning_os";

/** .env values can't hold real newlines on one line, so accept literal "\n" sequences as line breaks. */
export function normalizePem(value: string): string {
  return value.replace(/\\n/g, "\n");
}

/**
 * Resolves the database connection from the environment. Pure, so drizzle.config.ts and the app share it.
 *
 * - DATABASE_URL: the app's connection. For Supabase use the transaction pooler (port 6543).
 * - DATABASE_MIGRATION_URL: used by `db:migrate` / `db:push`. Use Supabase's session pooler or direct
 *   connection (port 5432); the transaction pooler isn't suited to migrations. Defaults to DATABASE_URL.
 * - DATABASE_SSL: "require" | "disable". Default: TLS for any non-local host, none for localhost.
 * - DATABASE_SSL_CA: optional PEM CA certificate for verifying the server (e.g. Supabase's root CA).
 * - DATABASE_POOL_MAX: connections per app instance (default 5).
 */
export function resolveDatabaseConfig(env: Record<string, string | undefined> = process.env, usage: "app" | "migrate" = "app") {
  const rawUrl =
    (usage === "migrate" ? env.DATABASE_MIGRATION_URL || env.DATABASE_URL : env.DATABASE_URL) || LOCAL_DATABASE_URL;

  // Strip sslmode from the URL: TLS is decided here, so the URL can't silently override it.
  const url = new URL(rawUrl);
  url.searchParams.delete("sslmode");
  const connectionString = url.toString();

  const isLocal = ["localhost", "127.0.0.1", "::1", "[::1]"].includes(url.hostname);
  const sslMode = env.DATABASE_SSL ?? (isLocal ? "disable" : "require");

  const ssl: PoolConfig["ssl"] =
    sslMode === "disable"
      ? false
      : { rejectUnauthorized: true, ...(env.DATABASE_SSL_CA ? { ca: normalizePem(env.DATABASE_SSL_CA) } : {}) };

  return {
    connectionString,
    ssl,
    max: Number(env.DATABASE_POOL_MAX) > 0 ? Number(env.DATABASE_POOL_MAX) : 5,
  };
}
