import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/server/core/auth";
import { withApi } from "@/server/core/api";
import { executeAtomicGitHubPush } from "@/server/modules/github/github.service";

export const POST = withApi(async (req: Request) => {
  const ctx = await requireUser();
  const body = z
    .object({
      repositoryId: z.string().uuid(),
      dateKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      commitMessage: z.string().min(3),
      files: z.array(z.object({ path: z.string().min(1), content: z.string() })).min(1),
      allowDuplicate: z.boolean().optional(),
    })
    .parse(await req.json());
  return NextResponse.json({ data: await executeAtomicGitHubPush(ctx, body) }, { status: 201 });
});
