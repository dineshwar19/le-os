import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/server/core/auth";
import { withApi } from "@/server/core/api";
import { generateAssessmentDraft } from "@/server/modules/ai/ai.service";

export const POST = withApi(async (req: Request) => {
  const ctx = await requireUser();
  const body = z
    .object({
      topic: z.string().min(2),
      notesContext: z.string().optional(),
      questionCount: z.number().int().min(3).max(10).optional(),
    })
    .parse(await req.json());
  return NextResponse.json({ data: await generateAssessmentDraft(ctx, body) });
});
