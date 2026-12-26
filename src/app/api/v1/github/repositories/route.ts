import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/server/core/auth";
import { withApi } from "@/server/core/api";
import { listRemoteRepositories, selectRepository } from "@/server/modules/github/github.service";

export const GET = withApi(async () => {
  const ctx = await requireUser();
  return NextResponse.json({ data: await listRemoteRepositories(ctx) });
});

export const POST = withApi(async (req: Request) => {
  const ctx = await requireUser();
  const body = z
    .object({
      owner: z.string().min(1),
      name: z.string().min(1),
      branch: z.string().min(1).default("main"),
      isPrivate: z.boolean().default(false),
      baseFolder: z.string().optional(),
    })
    .parse(await req.json());
  return NextResponse.json({ data: await selectRepository(ctx, body) }, { status: 201 });
});
