import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/server/core/auth";
import { withApi } from "@/server/core/api";
import { createFlashcards } from "@/server/modules/revisions/revisions.service";

const CreateFlashcardsSchema = z.object({
  items: z
    .array(
      z.object({
        front: z.string().min(1),
        back: z.string().min(1),
        chunkId: z.string().uuid().nullable().optional(),
      })
    )
    .min(1),
});

export const POST = withApi(async (req: Request) => {
  const ctx = await requireUser();
  const body = CreateFlashcardsSchema.parse(await req.json());
  return NextResponse.json({ data: await createFlashcards(ctx, body.items) }, { status: 201 });
});
