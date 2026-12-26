import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/server/core/auth";
import { withApi } from "@/server/core/api";
import { httpUrlSchema } from "@/server/core/validation";
import { deleteProject, updateProject } from "@/server/modules/projects/projects.service";

export const PATCH = withApi(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await requireUser();
  const { id } = await params;
  const body = z
    .object({
      title: z.string().min(2).optional(),
      description: z.string().nullable().optional(),
      status: z.enum(["PLANNING", "IN_PROGRESS", "COMPLETED", "ON_HOLD"]).optional(),
      githubRepoUrl: httpUrlSchema.or(z.literal("")).nullable().optional(),
      technicalChallenges: z.string().nullable().optional(),
      architecturalDecisions: z.string().nullable().optional(),
    })
    .parse(await req.json());
  const data = {
    ...body,
    ...(body.githubRepoUrl !== undefined ? { githubRepoUrl: body.githubRepoUrl || null } : {}),
  };
  return NextResponse.json({ data: await updateProject(ctx, id, data) });
});

export const DELETE = withApi(async (_: Request, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await requireUser();
  const { id } = await params;
  return NextResponse.json({ data: await deleteProject(ctx, id) });
});
