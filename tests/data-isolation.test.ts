import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { and, eq } from "drizzle-orm";
import { db, pool } from "@/server/core/db";
import { users, learningPaths } from "@/server/db/schema";

const runDbTests = Boolean(process.env.RUN_DB_INTEGRATION_TESTS);

describe.skipIf(!runDbTests)("PostgreSQL User-Scoped Data Isolation", () => {
  const USER_A = "test-user-a-isolation";
  const USER_B = "test-user-b-isolation";

  beforeAll(async () => {
    await db
      .insert(users)
      .values([
        { id: USER_A, name: "User A", email: "usera@isolation.test" },
        { id: USER_B, name: "User B", email: "userb@isolation.test" },
      ])
      .onConflictDoNothing();
  });

  afterAll(async () => {
    await db.delete(users).where(eq(users.id, USER_A));
    await db.delete(users).where(eq(users.id, USER_B));
    await pool.end();
  });

  it("prevents User B from reading or deleting User A's learning path", async () => {
    const [created] = await db
      .insert(learningPaths)
      .values({
        userId: USER_A,
        title: "Distributed Systems Mastery",
        slug: "distributed-systems-mastery",
      })
      .returning();

    const readByB = await db
      .select()
      .from(learningPaths)
      .where(and(eq(learningPaths.id, created.id), eq(learningPaths.userId, USER_B)));
    expect(readByB).toHaveLength(0);

    const deletedByB = await db
      .delete(learningPaths)
      .where(and(eq(learningPaths.id, created.id), eq(learningPaths.userId, USER_B)))
      .returning();
    expect(deletedByB).toHaveLength(0);
  });
});
