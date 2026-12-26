import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/server/core/auth";
import { withApi } from "@/server/core/api";
import { addChunkDependency, removeChunkDependency } from "@/server/modules/roadmap/roadmap.service";

const DepSchema = z.object({ prerequisiteChunkId: z.string().uuid() });

export const POST = withApi(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await requireUser();
  const { id } = await params;
  const body = DepSchema.parse(await req.json());
  return NextResponse.json({ data: await addChunkDependency(ctx, id, body.prerequisiteChunkId) }, { status: 201 });
});

export const DELETE = withApi(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await requireUser();
  const { id } = await params;
  const body = DepSchema.parse(await req.json());
  return NextResponse.json({ data: await removeChunkDependency(ctx, id, body.prerequisiteChunkId) });
});
