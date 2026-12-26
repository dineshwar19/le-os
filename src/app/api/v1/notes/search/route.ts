import { NextResponse } from "next/server";
import { requireUser } from "@/server/core/auth";
import { withApi } from "@/server/core/api";
import { searchNotes } from "@/server/modules/notes/notes.service";

export const GET = withApi(async (req: Request) => {
  const ctx = await requireUser();
  const q = new URL(req.url).searchParams.get("q") ?? "";
  return NextResponse.json({ data: await searchNotes(ctx, q) });
});
