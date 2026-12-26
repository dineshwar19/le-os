import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/server/core/auth";
import { withApi } from "@/server/core/api";
import { reorderModules } from "@/server/modules/roadmap/roadmap.service";

const ReorderSchema = z.object({
  orderedIds: z.array(z.string().uuid()).min(1),
});

export const PATCH = withApi(async (req: Request) => {
  const ctx = await requireUser();
  const body = ReorderSchema.parse(await req.json());
  return NextResponse.json({ data: await reorderModules(ctx, body.orderedIds) });
});
