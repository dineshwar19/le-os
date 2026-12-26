import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { auth } from "@/server/core/auth";
import { WorkspaceShell } from "@/components/layout/WorkspaceShell";

export default async function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) {
    redirect("/login");
  }

  return (
    <WorkspaceShell user={{ name: session.user.name, email: session.user.email }}>
      {children}
    </WorkspaceShell>
  );
}
