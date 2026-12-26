import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/server/core/auth";
import { withApi } from "@/server/core/api";
import { addProjectTask, toggleProjectTask } from "@/server/modules/projects/projects.service";

export const POST = withApi(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await requireUser();
  const { id } = await params;
  const body = z
    .object({ title: z.string().min(2), milestone: z.string().nullable().optional() })
    .parse(await req.json());
  return NextResponse.json({ data: await addProjectTask(ctx, id, body) }, { status: 201 });
});

export const PATCH = withApi(async (req: Request) => {
  const ctx = await requireUser();
  const body = z
    .object({ taskId: z.string().uuid(), isCompleted: z.boolean() })
    .parse(await req.json());
  return NextResponse.json({ data: await toggleProjectTask(ctx, body.taskId, body.isCompleted) });
});
