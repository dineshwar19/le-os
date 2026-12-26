import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/server/core/auth";
import { withApi } from "@/server/core/api";
import { createNote, listNotes } from "@/server/modules/notes/notes.service";

const CreateNoteSchema = z.object({
  title: z.string().min(1).max(200),
  contentMarkdown: z.string().optional(),
  chunkId: z.string().uuid().nullable().optional(),
  tags: z.array(z.string()).optional(),
  category: z.string().nullable().optional(),
  isBookmarked: z.boolean().optional(),
  isRevisionNote: z.boolean().optional(),
  publishToGithub: z.boolean().optional(),
});

export const GET = withApi(async (req: Request) => {
  const ctx = await requireUser();
  const { searchParams } = new URL(req.url);
  const data = await listNotes(ctx, {
    chunkId: searchParams.get("chunkId") ?? undefined,
    bookmarked: searchParams.get("bookmarked") === "true",
    revisionOnly: searchParams.get("revisionOnly") === "true",
    tag: searchParams.get("tag") ?? undefined,
  });
  return NextResponse.json({ data });
});

export const POST = withApi(async (req: Request) => {
  const ctx = await requireUser();
  const body = CreateNoteSchema.parse(await req.json());
  return NextResponse.json({ data: await createNote(ctx, body) }, { status: 201 });
});
