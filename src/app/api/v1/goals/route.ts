import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/server/core/auth";
import { withApi } from "@/server/core/api";
import { createGoal, listGoals } from "@/server/modules/roadmap/roadmap.service";

const CreateGoalSchema = z.object({
  title: z.string().min(2).max(160),
  description: z.string().max(1000).optional(),
  targetDate: z.string().nullable().optional(),
});

export const GET = withApi(async () => {
  const ctx = await requireUser();
  return NextResponse.json({ data: await listGoals(ctx) });
});

export const POST = withApi(async (req: Request) => {
  const ctx = await requireUser();
  const body = CreateGoalSchema.parse(await req.json());
  return NextResponse.json({ data: await createGoal(ctx, body) }, { status: 201 });
});
