import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/server/core/auth";
import { withApi } from "@/server/core/api";
import { addActivity, toggleActivity } from "@/server/modules/roadmap/roadmap.service";

export const POST = withApi(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await requireUser();
  const { id } = await params;
  const body = z.object({ title: z.string().min(2).max(200) }).parse(await req.json());
  return NextResponse.json({ data: await addActivity(ctx, id, body.title) }, { status: 201 });
});

export const PATCH = withApi(async (req: Request) => {
  const ctx = await requireUser();
  const body = z
    .object({ activityId: z.string().uuid(), isCompleted: z.boolean() })
    .parse(await req.json());
  return NextResponse.json({ data: await toggleActivity(ctx, body.activityId, body.isCompleted) });
});
