import { NextResponse } from "next/server";
import { requireUser } from "@/server/core/auth";
import { withApi } from "@/server/core/api";
import { listSyncHistory } from "@/server/modules/github/github.service";

export const GET = withApi(async () => {
  const ctx = await requireUser();
  return NextResponse.json({ data: await listSyncHistory(ctx) });
});
