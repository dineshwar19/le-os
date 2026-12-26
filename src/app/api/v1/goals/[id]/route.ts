import { NextResponse } from "next/server";
import { requireUser } from "@/server/core/auth";
import { withApi } from "@/server/core/api";
import { deleteGoal } from "@/server/modules/roadmap/roadmap.service";

export const DELETE = withApi(async (_: Request, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await requireUser();
  const { id } = await params;
  return NextResponse.json({ data: await deleteGoal(ctx, id) });
});
