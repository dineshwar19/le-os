import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/server/core/auth";
import { withApi } from "@/server/core/api";
import { getRequestTimeZone } from "@/server/core/request";
import { buildSyncPreview } from "@/server/modules/github/github.service";

export const POST = withApi(async (req: Request) => {
  const ctx = await requireUser();
  const body = z
    .object({
      repositoryId: z.string().uuid(),
      dateKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    })
    .parse(await req.json());
  return NextResponse.json({
    data: await buildSyncPreview(ctx, { ...body, timeZone: getRequestTimeZone(req) }),
  });
});
