import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/server/core/db";
import { learningChunks } from "@/server/db/schema";
import { requireUser } from "@/server/core/auth";
import { NotFoundError } from "@/server/core/errors";
import { withApi } from "@/server/core/api";
import { generateTopicBreakdown } from "@/server/modules/ai/ai.service";

export const POST = withApi(async (_: Request, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await requireUser();
  const { id } = await params;
  const [chunk] = await db
    .select()
    .from(learningChunks)
    .where(and(eq(learningChunks.id, id), eq(learningChunks.userId, ctx.userId)));
  if (!chunk) throw new NotFoundError("Learning chunk");

  return NextResponse.json({
    data: await generateTopicBreakdown(ctx, {
      chunkTitle: chunk.title,
      description: chunk.description,
    }),
  });
});
