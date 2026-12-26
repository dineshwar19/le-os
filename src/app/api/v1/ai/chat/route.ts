import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/server/core/auth";
import { withApi } from "@/server/core/api";
import { chatWithAssistant } from "@/server/modules/ai/ai.service";

export const POST = withApi(async (req: Request) => {
  const ctx = await requireUser();
  const body = z
    .object({
      messages: z.array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().min(1) })).min(1),
      contextSummary: z.string().optional(),
      deepThinking: z.boolean().optional(),
    })
    .parse(await req.json());
  return NextResponse.json({ data: await chatWithAssistant(ctx, body) });
});
