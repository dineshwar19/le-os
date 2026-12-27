import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";

interface RequestState {
  /** Set by requireUser() once the caller's identity is known for this request. */
  userId?: string;
}

const storage = new AsyncLocalStorage<RequestState>();

/** Runs `fn` with a fresh per-request state. Used by withApi. */
export function runWithRequestState<T>(fn: () => T): T {
  return storage.run({}, fn);
}

/** Records the authenticated user for the current request, so withApi can invalidate their cache. */
export function noteRequestUser(userId: string): void {
  const state = storage.getStore();
  if (state) state.userId = userId;
}

export function currentRequestUser(): string | undefined {
  return storage.getStore()?.userId;
}
