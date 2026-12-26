import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/server/core/auth";
import { withApi } from "@/server/core/api";
import { createChunk } from "@/server/modules/roadmap/roadmap.service";

const CreateChunkSchema = z.object({
  title: z.string().min(2).max(200),
  description: z.string().max(2000).optional(),
  learningObjectives: z.string().max(2000).optional(),
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]).optional(),
  estimatedMinutes: z.number().int().min(5).max(1200).nullable().optional(),
  dueDate: z.string().nullable().optional(),
});

export const POST = withApi(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await requireUser();
  const { id } = await params;
  const body = CreateChunkSchema.parse(await req.json());
  return NextResponse.json({ data: await createChunk(ctx, id, body) }, { status: 201 });
});
