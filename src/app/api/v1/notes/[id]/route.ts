import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/server/core/auth";
import { withApi } from "@/server/core/api";
import { deleteNote, getNote, updateNote } from "@/server/modules/notes/notes.service";

const UpdateNoteSchema = z.object({
  title: z.string().min(1).max(200).optional(),
  contentMarkdown: z.string().optional(),
  chunkId: z.string().uuid().nullable().optional(),
  tags: z.array(z.string()).optional(),
  category: z.string().nullable().optional(),
  isBookmarked: z.boolean().optional(),
  isRevisionNote: z.boolean().optional(),
  publishToGithub: z.boolean().optional(),
});

export const GET = withApi(async (_: Request, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await requireUser();
  const { id } = await params;
  return NextResponse.json({ data: await getNote(ctx, id) });
});

export const PATCH = withApi(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await requireUser();
  const { id } = await params;
  const body = UpdateNoteSchema.parse(await req.json());
  return NextResponse.json({ data: await updateNote(ctx, id, body) });
});

export const DELETE = withApi(async (_: Request, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await requireUser();
  const { id } = await params;
  return NextResponse.json({ data: await deleteNote(ctx, id) });
});
