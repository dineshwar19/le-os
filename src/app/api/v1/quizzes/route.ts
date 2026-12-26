import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/server/core/auth";
import { withApi } from "@/server/core/api";
import { createQuiz } from "@/server/modules/revisions/revisions.service";

const CreateQuizSchema = z.object({
  title: z.string().min(2),
  chunkId: z.string().uuid().nullable().optional(),
  questions: z
    .array(
      z.object({
        id: z.string(),
        type: z.enum(["MCQ", "SHORT_ANSWER"]),
        prompt: z.string().min(3),
        options: z.array(z.string()).optional(),
        correctAnswer: z.string().min(1),
        explanation: z.string().min(1),
      })
    )
    .min(1),
});

export const POST = withApi(async (req: Request) => {
  const ctx = await requireUser();
  const body = CreateQuizSchema.parse(await req.json());
  return NextResponse.json({ data: await createQuiz(ctx, body) }, { status: 201 });
});
