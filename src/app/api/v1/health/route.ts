import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { db } from "@/server/core/db";

export async function GET() {
  try {
    await db.execute(sql`SELECT 1`);
    return NextResponse.json({ data: { status: "ok", database: "connected" } });
  } catch {
    return NextResponse.json(
      { error: { code: "DB_UNAVAILABLE", message: "Database health check failed" } },
      { status: 503 }
    );
  }
}
