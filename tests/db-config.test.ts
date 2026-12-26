import { describe, it, expect } from "vitest";
import { normalizePem, resolveDatabaseConfig } from "@/server/core/db-config";

describe("Database connection config", () => {
  it("requires TLS for a Supabase host and keeps the pooler port", () => {
    const cfg = resolveDatabaseConfig({
      DATABASE_URL: "postgresql://postgres.abc:pw@aws-0-ap-south-1.pooler.supabase.com:6543/postgres",
    });
    expect(cfg.ssl).toEqual({ rejectUnauthorized: true });
    expect(cfg.connectionString).toContain(":6543/postgres");
  });

  it("disables TLS for localhost by default", () => {
    expect(resolveDatabaseConfig({ DATABASE_URL: "postgresql://u:p@localhost:5432/db" }).ssl).toBe(false);
  });

  it("strips sslmode from the URL so it cannot override the decided TLS setting", () => {
    const cfg = resolveDatabaseConfig({
      DATABASE_URL: "postgresql://u:p@db.example.com:5432/db?sslmode=disable",
    });
    expect(cfg.connectionString).not.toContain("sslmode");
    expect(cfg.ssl).toEqual({ rejectUnauthorized: true });
  });

  it("passes a custom CA certificate through when provided", () => {
    const cfg = resolveDatabaseConfig({
      DATABASE_URL: "postgresql://u:p@db.example.com:5432/db",
      DATABASE_SSL_CA: "-----BEGIN CERTIFICATE-----",
    });
    expect(cfg.ssl).toEqual({ rejectUnauthorized: true, ca: "-----BEGIN CERTIFICATE-----" });
  });

  it("uses the migration URL for migrations and the app URL otherwise", () => {
    const env = {
      DATABASE_URL: "postgresql://app@pooler.example.com:6543/db",
      DATABASE_MIGRATION_URL: "postgresql://migrate@direct.example.com:5432/db",
    };
    expect(resolveDatabaseConfig(env, "migrate").connectionString).toContain("direct.example.com");
    expect(resolveDatabaseConfig(env, "app").connectionString).toContain("pooler.example.com");
  });

  it("defaults the pool size and honours an override", () => {
    expect(resolveDatabaseConfig({ DATABASE_URL: "postgresql://u:p@localhost/db" }).max).toBe(5);
    expect(resolveDatabaseConfig({ DATABASE_URL: "postgresql://u:p@localhost/db", DATABASE_POOL_MAX: "12" }).max).toBe(12);
  });

  it("turns literal \\n sequences in a single-line PEM into real line breaks", () => {
    const pem = "-----BEGIN CERTIFICATE-----\\nMIIB\\n-----END CERTIFICATE-----";
    expect(normalizePem(pem)).toBe("-----BEGIN CERTIFICATE-----\nMIIB\n-----END CERTIFICATE-----");
  });
});
