import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/server/core/auth";
import { withApi } from "@/server/core/api";
import { reorderChunks } from "@/server/modules/roadmap/roadmap.service";

const ReorderChunksSchema = z.object({
  items: z.array(
    z.object({
      id: z.string().uuid(),
      moduleId: z.string().uuid(),
      sortOrder: z.number().int().min(0),
    })
  ),
});

export const PATCH = withApi(async (req: Request) => {
  const ctx = await requireUser();
  const body = ReorderChunksSchema.parse(await req.json());
  return NextResponse.json({ data: await reorderChunks(ctx, body.items) });
});
