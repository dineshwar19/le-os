import { NextResponse } from "next/server";
import { requireUser } from "@/server/core/auth";
import { withApi } from "@/server/core/api";
import { GeneratedRoadmapSchema } from "@/server/modules/ai/schemas";
import { importRoadmapDraft } from "@/server/modules/roadmap/roadmap.service";

export const POST = withApi(async (req: Request) => {
  const ctx = await requireUser();
  const draft = GeneratedRoadmapSchema.parse(await req.json());

  // One transaction: the roadmap is created completely or not at all.
  const path = await importRoadmapDraft(ctx, draft);

  return NextResponse.json({ data: path }, { status: 201 });
});
