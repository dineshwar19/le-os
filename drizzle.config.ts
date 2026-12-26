import { existsSync } from "node:fs";
import { defineConfig } from "drizzle-kit";
import { resolveDatabaseConfig } from "./src/server/core/db-config";

// drizzle-kit only auto-loads `.env`. Load `.env.local` too, as Next.js does. Existing env vars win.
if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const { connectionString, ssl } = resolveDatabaseConfig(process.env, "migrate");

export default defineConfig({
  schema: "./src/server/db/schema/index.ts",
  out: "./src/server/db/migrations",
  dialect: "postgresql",
  dbCredentials: { url: connectionString, ssl },
  strict: true,
  verbose: true,
});
