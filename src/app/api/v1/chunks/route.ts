import { NextResponse } from "next/server";
import { requireUser } from "@/server/core/auth";
import { withApi } from "@/server/core/api";
import { listAllUserChunks } from "@/server/modules/roadmap/roadmap.service";

export const GET = withApi(async () => {
  const ctx = await requireUser();
  return NextResponse.json({ data: await listAllUserChunks(ctx) });
});
