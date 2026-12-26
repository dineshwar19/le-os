import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/server/core/auth";
import { withApi } from "@/server/core/api";
import { httpUrlSchema } from "@/server/core/validation";
import { createResource, listResources } from "@/server/modules/resources/resources.service";

const CreateResourceSchema = z.object({
  title: z.string().min(2).max(200),
  url: httpUrlSchema,
  type: z.enum(["YOUTUBE", "DOCS", "GITHUB_REPO", "ARTICLE", "BLOG", "PDF", "COURSE", "OTHER"]).optional(),
  pathId: z.string().uuid().nullable().optional(),
  moduleId: z.string().uuid().nullable().optional(),
  chunkId: z.string().uuid().nullable().optional(),
  notes: z.string().nullable().optional(),
});

export const GET = withApi(async (req: Request) => {
  const ctx = await requireUser();
  const { searchParams } = new URL(req.url);
  return NextResponse.json({
    data: await listResources(ctx, {
      pathId: searchParams.get("pathId") ?? undefined,
      chunkId: searchParams.get("chunkId") ?? undefined,
    }),
  });
});

export const POST = withApi(async (req: Request) => {
  const ctx = await requireUser();
  const body = CreateResourceSchema.parse(await req.json());
  return NextResponse.json({ data: await createResource(ctx, body) }, { status: 201 });
});
