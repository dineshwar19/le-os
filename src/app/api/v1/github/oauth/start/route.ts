import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { requireUser } from "@/server/core/auth";
import { AppError } from "@/server/core/errors";
import { withApi } from "@/server/core/api";
import { OAUTH_STATE_COOKIE } from "@/server/modules/github/oauth-state";

export const GET = withApi(async () => {
  await requireUser();
  const clientId = process.env.GITHUB_CLIENT_ID;
  const redirectUri = process.env.GITHUB_OAUTH_REDIRECT_URI;
  if (!clientId || !redirectUri) {
    throw new AppError(
      "GITHUB_OAUTH_NOT_CONFIGURED",
      "Set GITHUB_CLIENT_ID and GITHUB_OAUTH_REDIRECT_URI in .env.local, or connect with a fine-grained GitHub token.",
      503
    );
  }

  // Anti-CSRF: GitHub must echo this value back, and it must match the cookie set here.
  const state = randomBytes(32).toString("hex");
  (await cookies()).set(OAUTH_STATE_COOKIE, state, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/api/v1/github/oauth",
    maxAge: 600,
  });

  const url = new URL("https://github.com/login/oauth/authorize");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("scope", "repo read:user");
  url.searchParams.set("state", state);
  return NextResponse.redirect(url.toString());
});
