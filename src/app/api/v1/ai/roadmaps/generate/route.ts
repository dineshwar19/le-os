import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/server/core/auth";
import { withApi } from "@/server/core/api";
import { generateRoadmapDraft } from "@/server/modules/ai/ai.service";

export const POST = withApi(async (req: Request) => {
  const ctx = await requireUser();
  const body = z
    .object({
      topic: z.string().min(2),
      currentLevel: z.string().default("Intermediate"),
      goal: z.string().min(3),
      weeklyHours: z.number().min(1).max(80).default(10),
    })
    .parse(await req.json());
  return NextResponse.json({ data: await generateRoadmapDraft(ctx, body) });
});
