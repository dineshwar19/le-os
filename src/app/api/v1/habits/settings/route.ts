import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/server/core/auth";
import { withApi } from "@/server/core/api";
import { updateHabitSettings } from "@/server/modules/analytics/analytics.service";

export const PATCH = withApi(async (req: Request) => {
  const ctx = await requireUser();
  const body = z
    .object({
      dailyTargetMinutes: z.number().int().min(10).max(720).optional(),
      weeklyTargetMinutes: z.number().int().min(30).max(4000).optional(),
      monthlyChunkTarget: z.number().int().min(1).max(200).optional(),
      themePreference: z.enum(["dark", "light"]).optional(),
    })
    .parse(await req.json());
  return NextResponse.json({ data: await updateHabitSettings(ctx, body) });
});
