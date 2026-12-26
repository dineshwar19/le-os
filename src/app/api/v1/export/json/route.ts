import { NextResponse } from "next/server";
import { requireUser } from "@/server/core/auth";
import { withApi } from "@/server/core/api";
import { exportFullUserWorkspaceJson } from "@/server/modules/export/export.service";

export const GET = withApi(async () => {
  const ctx = await requireUser();
  const snapshot = await exportFullUserWorkspaceJson(ctx);
  return new NextResponse(JSON.stringify(snapshot, null, 2), {
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="le-os-backup-${new Date().toISOString().slice(0, 10)}.json"`,
    },
  });
});
