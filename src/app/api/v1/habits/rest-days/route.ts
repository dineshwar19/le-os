import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/server/core/auth";
import { withApi } from "@/server/core/api";
import { toggleRestDay } from "@/server/modules/analytics/analytics.service";

export const POST = withApi(async (req: Request) => {
  const ctx = await requireUser();
  const body = z
    .object({ dateKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), reason: z.string().optional() })
    .parse(await req.json());
  return NextResponse.json({ data: await toggleRestDay(ctx, body.dateKey, body.reason) });
});
