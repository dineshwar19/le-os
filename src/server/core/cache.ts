import "server-only";
import { revalidateTag, unstable_cache } from "next/cache";

/** How long a cached read may be served without a write. Time-based values (streak, due items) can be up to this stale. */
export const USER_CACHE_SECONDS = 60;

/** Every cached read is tagged with its owner, so one invalidation clears exactly that user's cache. */
export function userCacheTag(userId: string): string {
  return `user:${userId}`;
}

/**
 * Wraps a per-user read in the Next.js data cache. The key includes the user id and the JSON of the
 * other arguments (such as the time zone), so users and zones never share an entry.
 */
export function cachedForUser<A extends unknown[], T>(
  name: string,
  fn: (userId: string, ...args: A) => Promise<T>
): (userId: string, ...args: A) => Promise<T> {
  return (userId, ...args) =>
    unstable_cache(() => fn(userId, ...args), [name, userId, JSON.stringify(args)], {
      tags: [userCacheTag(userId)],
      revalidate: USER_CACHE_SECONDS,
    })();
}

/** Marks every cached read for this user as stale. Call after any write that user can see. */
export function invalidateUserCache(userId: string): void {
  revalidateTag(userCacheTag(userId));
}
