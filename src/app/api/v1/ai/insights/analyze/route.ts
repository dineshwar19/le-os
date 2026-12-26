import { NextResponse } from "next/server";
import { requireUser } from "@/server/core/auth";
import { withApi } from "@/server/core/api";
import { getRequestTimeZone } from "@/server/core/request";
import { analyzeKnowledgeGaps } from "@/server/modules/ai/ai.service";
import { getDashboardAndAnalytics } from "@/server/modules/analytics/analytics.service";
import { listSessionsWithSummaries } from "@/server/modules/sessions/sessions.service";

export const POST = withApi(async (req: Request) => {
  const ctx = await requireUser();
  const timeZone = getRequestTimeZone(req);
  const [analytics, sessionData] = await Promise.all([
    getDashboardAndAnalytics(ctx, timeZone),
    listSessionsWithSummaries(ctx, timeZone),
  ]);

  const completedTopics = analytics.recentTopics
    .filter((c) => c.status === "COMPLETED")
    .map((c) => c.title);
  const difficulties = sessionData.sessions
    .map((s) => s.difficulties)
    .filter((d): d is string => Boolean(d && d.trim()))
    .slice(0, 8);

  return NextResponse.json({
    data: await analyzeKnowledgeGaps(ctx, {
      completedTopics,
      difficulties,
      missedQuestions: [],
      weeklyMinutes: analytics.kpis.weeklyMinutes,
    }),
  });
});
