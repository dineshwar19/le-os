import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/server/core/auth";
import { withApi } from "@/server/core/api";
import { updateSessionNotes } from "@/server/modules/sessions/sessions.service";

const PatchSessionSchema = z.object({
  sessionNotes: z.string().optional(),
  conceptsLearned: z.string().optional(),
  difficulties: z.string().optional(),
  questions: z.string().optional(),
});

export const PATCH = withApi(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await requireUser();
  const { id } = await params;
  const body = PatchSessionSchema.parse(await req.json());
  return NextResponse.json({ data: await updateSessionNotes(ctx, id, body) });
});
