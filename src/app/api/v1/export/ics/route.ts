import { NextResponse } from "next/server";
import { requireUser } from "@/server/core/auth";
import { withApi } from "@/server/core/api";
import { exportLearningCalendarIcs } from "@/server/modules/export/export.service";

export const GET = withApi(async () => {
  const ctx = await requireUser();
  const ics = await exportLearningCalendarIcs(ctx);
  return new NextResponse(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'attachment; filename="le-os-schedule.ics"',
    },
  });
});
