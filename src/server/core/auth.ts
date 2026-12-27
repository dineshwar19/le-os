import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { headers } from "next/headers";
import { db } from "./db";
import * as schema from "@/server/db/schema";
import { UnauthorizedError } from "./errors";
import { noteRequestUser } from "./request-context";

export const auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: {
      user: schema.users,
      session: schema.sessions,
      account: schema.accounts,
      verification: schema.verifications,
    },
  }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
  },
  session: {
    expiresIn: 60 * 60 * 24 * 14,
    updateAge: 60 * 60 * 24,
    // Keep a signed copy of the session in a cookie for 5 minutes, so most requests skip the
    // database session lookup. A session revoked elsewhere can stay valid for up to this window.
    cookieCache: {
      enabled: true,
      maxAge: 60 * 5,
    },
  },
  // Brute-force protection on auth endpoints (per IP and path).
  rateLimit: {
    enabled: true,
    window: 60,
    max: 20,
  },
});

export interface RequestContext {
  userId: string;
  email: string;
  name: string;
}

export async function requireUser(): Promise<RequestContext> {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session?.user) {
    throw new UnauthorizedError();
  }

  noteRequestUser(session.user.id);
  return {
    userId: session.user.id,
    email: session.user.email,
    name: session.user.name,
  };
}
