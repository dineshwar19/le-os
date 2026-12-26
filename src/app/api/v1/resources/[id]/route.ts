import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/server/core/auth";
import { withApi } from "@/server/core/api";
import { httpUrlSchema } from "@/server/core/validation";
import { deleteResource, updateResource } from "@/server/modules/resources/resources.service";

export const PATCH = withApi(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await requireUser();
  const { id } = await params;
  const body = z
    .object({
      title: z.string().min(2).optional(),
      url: httpUrlSchema.optional(),
      isCompleted: z.boolean().optional(),
      notes: z.string().nullable().optional(),
    })
    .parse(await req.json());
  return NextResponse.json({ data: await updateResource(ctx, id, body) });
});

export const DELETE = withApi(async (_: Request, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await requireUser();
  const { id } = await params;
  return NextResponse.json({ data: await deleteResource(ctx, id) });
});
