import "server-only";

/** The authenticated user every service call is scoped to. Services must filter by `userId`. */
export interface UserScope {
  userId: string;
}
