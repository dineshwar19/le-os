import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/server/core/auth";
import { withApi } from "@/server/core/api";
import {
  disconnectGitHub,
  getGitHubConnectionStatus,
  saveGitHubTokenConnection,
} from "@/server/modules/github/github.service";

export const GET = withApi(async () => {
  const ctx = await requireUser();
  return NextResponse.json({ data: await getGitHubConnectionStatus(ctx) });
});

/**
 * Supports connecting via a fine-grained Personal Access Token (server-side encrypted)
 * in addition to GitHub OAuth for frictionless solo setup.
 */
export const POST = withApi(async (req: Request) => {
  const ctx = await requireUser();
  const body = z.object({ personalAccessToken: z.string().min(10) }).parse(await req.json());
  const saved = await saveGitHubTokenConnection(ctx, body.personalAccessToken, "contents:write");
  return NextResponse.json({
    data: { githubUsername: saved.githubUsername, avatarUrl: saved.avatarUrl },
  });
});

export const DELETE = withApi(async () => {
  const ctx = await requireUser();
  return NextResponse.json({ data: await disconnectGitHub(ctx) });
});
