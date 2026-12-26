import { NextResponse } from "next/server";
import { requireUser } from "@/server/core/auth";
import { withApi } from "@/server/core/api";
import { listNoteRevisions } from "@/server/modules/notes/notes.service";

export const GET = withApi(async (_: Request, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await requireUser();
  const { id } = await params;
  return NextResponse.json({ data: await listNoteRevisions(ctx, id) });
});
