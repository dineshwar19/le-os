import "server-only";
import { timingSafeEqual } from "node:crypto";

export const OAUTH_STATE_COOKIE = "gh_oauth_state";

/** Constant-time comparison of the OAuth `state` returned by GitHub against the value we issued. */
export function isValidOAuthState(returned: string | null, expected: string | undefined): boolean {
  if (!returned || !expected || returned.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(returned), Buffer.from(expected));
}
