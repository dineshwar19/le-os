import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { requireUser } from "@/server/core/auth";
import { saveGitHubTokenConnection } from "@/server/modules/github/github.service";
import { isValidOAuthState, OAUTH_STATE_COOKIE } from "@/server/modules/github/oauth-state";

export async function GET(req: Request) {
  const cookieStore = await cookies();
  const expectedState = cookieStore.get(OAUTH_STATE_COOKIE)?.value;
  // One-time use: the state is consumed whatever the outcome.
  cookieStore.delete({ name: OAUTH_STATE_COOKIE, path: "/api/v1/github/oauth" });

  try {
    const ctx = await requireUser();
    const params = new URL(req.url).searchParams;

    if (!isValidOAuthState(params.get("state"), expectedState)) {
      return NextResponse.redirect(new URL("/github?error=oauth_state", req.url));
    }

    const code = params.get("code");
    if (!code) {
      return NextResponse.redirect(new URL("/github?error=missing_code", req.url));
    }

    const tokenRes = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({
        client_id: process.env.GITHUB_CLIENT_ID,
        client_secret: process.env.GITHUB_CLIENT_SECRET,
        code,
      }),
    });
    const tokenJson = (await tokenRes.json()) as { access_token?: string; scope?: string };
    if (!tokenJson.access_token) {
      return NextResponse.redirect(new URL("/github?error=oauth_failed", req.url));
    }

    await saveGitHubTokenConnection(ctx, tokenJson.access_token, tokenJson.scope);
    return NextResponse.redirect(new URL("/github?connected=1", req.url));
  } catch (err) {
    console.error("[GITHUB_OAUTH_CALLBACK_FAILED]", err);
    return NextResponse.redirect(new URL("/github?error=oauth_error", req.url));
  }
}
