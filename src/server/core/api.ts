import "server-only";
import { NextResponse } from "next/server";
import { handleApiError } from "./errors";
import { currentRequestUser, runWithRequestState } from "./request-context";
import { invalidateUserCache } from "./cache";

type Handler<A extends unknown[]> = (...args: A) => Promise<Response>;

const WRITE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/**
 * Wraps a route handler so any thrown error is mapped to the standard JSON error envelope.
 * After a write, the authenticated user's cached reads are invalidated, whether the write succeeded or not
 * (a failed multi-step write may still have changed some rows).
 * Usage: `export const GET = withApi(async () => NextResponse.json({ data }));`
 */
export function withApi<A extends unknown[]>(handler: Handler<A>): Handler<A> {
  return (...args: A) =>
    runWithRequestState(async () => {
      const method = (args[0] as Request | undefined)?.method ?? "GET";
      try {
        return await handler(...args);
      } catch (err) {
        return handleApiError(err) as NextResponse;
      } finally {
        const userId = currentRequestUser();
        if (userId && WRITE_METHODS.has(method)) invalidateUserCache(userId);
      }
    });
}
