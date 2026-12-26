import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/server/core/auth";
import { withApi } from "@/server/core/api";
import { startSession } from "@/server/modules/sessions/sessions.service";

const StartSchema = z.object({
  pathId: z.string().uuid().nullable().optional(),
  chunkId: z.string().uuid().nullable().optional(),
});

export const POST = withApi(async (req: Request) => {
  const ctx = await requireUser();
  const body = StartSchema.parse(await req.json().catch(() => ({})));
  return NextResponse.json({ data: await startSession(ctx, body) }, { status: 201 });
});
