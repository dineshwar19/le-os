import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/server/core/auth";
import { withApi } from "@/server/core/api";
import { reviewFlashcard } from "@/server/modules/revisions/revisions.service";

export const POST = withApi(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await requireUser();
  const { id } = await params;
  const body = z.object({ rating: z.enum(["AGAIN", "HARD", "GOOD", "EASY"]) }).parse(await req.json());
  return NextResponse.json({ data: await reviewFlashcard(ctx, id, body.rating) });
});
