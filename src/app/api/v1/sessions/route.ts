import { NextResponse } from "next/server";
import { requireUser } from "@/server/core/auth";
import { withApi } from "@/server/core/api";
import { getRequestTimeZone } from "@/server/core/request";
import { listSessionsWithSummaries } from "@/server/modules/sessions/sessions.service";

export const GET = withApi(async (req: Request) => {
  const ctx = await requireUser();
  return NextResponse.json({
    data: await listSessionsWithSummaries(ctx, getRequestTimeZone(req)),
  });
});
