import { NextResponse } from "next/server";
import { requireUser } from "@/server/core/auth";
import { withApi } from "@/server/core/api";
import { deletePath, getPathTree } from "@/server/modules/roadmap/roadmap.service";

export const GET = withApi(async (_: Request, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await requireUser();
  const { id } = await params;
  return NextResponse.json({ data: await getPathTree(ctx, id) });
});

export const DELETE = withApi(async (_: Request, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await requireUser();
  const { id } = await params;
  return NextResponse.json({ data: await deletePath(ctx, id) });
});
