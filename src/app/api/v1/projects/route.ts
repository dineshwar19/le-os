import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/server/core/auth";
import { withApi } from "@/server/core/api";
import { httpUrlSchema } from "@/server/core/validation";
import { createProject, listProjects } from "@/server/modules/projects/projects.service";

const CreateProjectSchema = z.object({
  title: z.string().min(2).max(200),
  description: z.string().optional(),
  pathId: z.string().uuid().nullable().optional(),
  chunkId: z.string().uuid().nullable().optional(),
  githubRepoUrl: httpUrlSchema.or(z.literal("")).nullable().optional(),
  technicalChallenges: z.string().nullable().optional(),
  architecturalDecisions: z.string().nullable().optional(),
});

export const GET = withApi(async () => {
  const ctx = await requireUser();
  return NextResponse.json({ data: await listProjects(ctx) });
});

export const POST = withApi(async (req: Request) => {
  const ctx = await requireUser();
  const body = CreateProjectSchema.parse(await req.json());
  return NextResponse.json(
    {
      data: await createProject(ctx, {
        ...body,
        githubRepoUrl: body.githubRepoUrl || null,
      }),
    },
    { status: 201 }
  );
});
