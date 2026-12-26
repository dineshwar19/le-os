import "server-only";
import { NextResponse } from "next/server";
import { handleApiError } from "./errors";

type Handler<A extends unknown[]> = (...args: A) => Promise<Response>;

/**
 * Wraps a route handler so any thrown error is mapped to the standard JSON error envelope.
 * Usage: `export const GET = withApi(async () => NextResponse.json({ data }));`
 */
export function withApi<A extends unknown[]>(handler: Handler<A>): Handler<A> {
  return async (...args: A) => {
    try {
      return await handler(...args);
    } catch (err) {
      return handleApiError(err) as NextResponse;
    }
  };
}
