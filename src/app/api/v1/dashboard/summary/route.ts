import { NextResponse } from "next/server";
import { requireUser } from "@/server/core/auth";
import { withApi } from "@/server/core/api";
import { getRequestTimeZone } from "@/server/core/request";
import { getDashboardAndAnalytics } from "@/server/modules/analytics/analytics.service";

export const GET = withApi(async (req: Request) => {
  const ctx = await requireUser();
  const data = await getDashboardAndAnalytics(ctx, getRequestTimeZone(req));
  return NextResponse.json({ data });
});
