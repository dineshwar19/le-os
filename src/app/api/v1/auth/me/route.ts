import { NextResponse } from "next/server";
import { requireUser } from "@/server/core/auth";
import { withApi } from "@/server/core/api";

export const GET = withApi(async () => {
  const user = await requireUser();
  return NextResponse.json({ data: user });
});
