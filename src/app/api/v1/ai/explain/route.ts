import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/server/core/auth";
import { withApi } from "@/server/core/api";
import { explainTopic } from "@/server/modules/ai/ai.service";

export const POST = withApi(async (req: Request) => {
  const ctx = await requireUser();
  const body = z
    .object({
      topic: z.string().min(2),
      level: z.enum(["BEGINNER", "INTERMEDIATE", "ADVANCED"]),
      context: z.string().optional(),
    })
    .parse(await req.json());
  return NextResponse.json({ data: await explainTopic(ctx, body) });
});
