import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/server/core/auth";
import { withApi } from "@/server/core/api";
import { stopSession } from "@/server/modules/sessions/sessions.service";

const StopSchema = z.object({
  sessionNotes: z.string().optional(),
  conceptsLearned: z.string().optional(),
  difficulties: z.string().optional(),
  questions: z.string().optional(),
});

export const POST = withApi(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await requireUser();
  const { id } = await params;
  const body = StopSchema.parse(await req.json().catch(() => ({})));
  return NextResponse.json({ data: await stopSession(ctx, id, body) });
});
