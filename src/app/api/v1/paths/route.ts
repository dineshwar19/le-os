import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/server/core/auth";
import { withApi } from "@/server/core/api";
import { createPath, listPathsWithProgress } from "@/server/modules/roadmap/roadmap.service";

const CreatePathSchema = z.object({
  title: z.string().min(2).max(160),
  description: z.string().max(2000).optional(),
  goalId: z.string().uuid().nullable().optional(),
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]).optional(),
  targetDate: z.string().nullable().optional(),
});

export const GET = withApi(async () => {
  const ctx = await requireUser();
  return NextResponse.json({ data: await listPathsWithProgress(ctx) });
});

export const POST = withApi(async (req: Request) => {
  const ctx = await requireUser();
  const body = CreatePathSchema.parse(await req.json());
  return NextResponse.json({ data: await createPath(ctx, body) }, { status: 201 });
});
