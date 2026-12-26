import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/server/core/auth";
import { withApi } from "@/server/core/api";
import { createModule } from "@/server/modules/roadmap/roadmap.service";

const CreateModuleSchema = z.object({
  title: z.string().min(2).max(160),
  description: z.string().max(1000).optional(),
});

export const POST = withApi(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await requireUser();
  const { id } = await params;
  const body = CreateModuleSchema.parse(await req.json());
  return NextResponse.json({ data: await createModule(ctx, id, body) }, { status: 201 });
});
