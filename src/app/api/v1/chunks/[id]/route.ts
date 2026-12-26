import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/server/core/auth";
import { withApi } from "@/server/core/api";
import { updateChunk } from "@/server/modules/roadmap/roadmap.service";

const UpdateChunkSchema = z.object({
  title: z.string().min(2).max(200).optional(),
  description: z.string().max(3000).nullable().optional(),
  learningObjectives: z.string().max(3000).nullable().optional(),
  status: z.enum(["NOT_STARTED", "IN_PROGRESS", "COMPLETED", "NEEDS_REVISION", "ON_HOLD"]).optional(),
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]).optional(),
  estimatedMinutes: z.number().int().min(5).max(1200).nullable().optional(),
  dueDate: z.string().nullable().optional(),
});

export const PATCH = withApi(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await requireUser();
  const { id } = await params;
  const body = UpdateChunkSchema.parse(await req.json());
  return NextResponse.json({ data: await updateChunk(ctx, id, body) });
});
