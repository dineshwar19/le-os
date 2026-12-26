"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Map,
  Timer,
  FileText,
  Sparkles,
  RotateCcw,
  BarChart3,
  BookMarked,
  FolderGit2,
  Github,
  Settings,
  LogOut,
  Sun,
  Moon,
  UploadCloud,
} from "lucide-react";
import { signOut } from "@/lib/auth-client";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/primitives";

const NAV_ITEMS = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { label: "Learning Paths", href: "/paths", icon: Map },
  { label: "Study Sessions", href: "/sessions", icon: Timer },
  { label: "My Notes", href: "/notes", icon: FileText },
  { label: "AI Assistant", href: "/ai", icon: Sparkles },
  { label: "Revision Center", href: "/revisions", icon: RotateCcw },
  { label: "Analytics", href: "/analytics", icon: BarChart3 },
  { label: "Resource Library", href: "/resources", icon: BookMarked },
  { label: "Projects", href: "/projects", icon: FolderGit2 },
  { label: "GitHub Sync", href: "/github", icon: Github },
  { label: "Settings", href: "/settings", icon: Settings },
];

export function WorkspaceShell({
  user,
  children,
}: {
  user: { name: string; email: string };
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [theme, setTheme] = useState<"dark" | "light">("dark");

  useEffect(() => {
    const saved = window.localStorage.getItem("learning-os-theme") as "dark" | "light" | null;
    const initial = saved ?? "dark";
    setTheme(initial);
    document.documentElement.setAttribute("data-theme", initial);
  }, []);

  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    window.localStorage.setItem("learning-os-theme", next);
    document.documentElement.setAttribute("data-theme", next);
  };

  const handleLogout = async () => {
    await signOut();
    router.push("/login");
    router.refresh();
  };

  return (
    <div className="flex min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Fixed Left Sidebar */}
      <aside className="sticky top-0 flex h-screen w-60 shrink-0 flex-col border-r bg-[var(--bg-surface)]">
        <div className="flex h-13 items-center gap-2.5 border-b px-4">
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[var(--accent-primary)] text-xs font-bold text-white">
            OS
          </div>
          <div>
            <div className="text-sm font-semibold leading-none">LE OS</div>
            <div className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
              Personal Engineering OS
            </div>
          </div>
        </div>

        <nav className="flex-1 space-y-0.5 overflow-y-auto px-2.5 py-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm transition-colors",
                  active
                    ? "bg-[var(--bg-elevated)] font-medium text-[var(--text-primary)]"
                    : "text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]/60 hover:text-[var(--text-primary)]"
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="border-t p-3">
          <div className="mb-2 truncate text-xs font-medium">{user.name}</div>
          <div className="mb-3 truncate text-[11px] text-[var(--text-secondary)]">{user.email}</div>
          <div className="flex items-center gap-1.5">
            <Button variant="secondary" size="sm" onClick={toggleTheme} className="flex-1">
              {theme === "dark" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              {theme === "dark" ? "Light" : "Dark"}
            </Button>
            <Button variant="ghost" size="sm" onClick={handleLogout} title="Sign out">
              <LogOut className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </aside>

      {/* Main Content Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-10 flex h-13 items-center justify-between border-b bg-[var(--bg-surface)]/90 px-6 backdrop-blur">
          <div className="text-xs font-medium uppercase tracking-wider text-[var(--text-secondary)]">
            {NAV_ITEMS.find((i) => pathname === i.href || pathname.startsWith(`${i.href}/`))?.label ??
              "Workspace"}
          </div>
          <div className="flex items-center gap-2.5">
            <Link href="/sessions">
              <Button variant="secondary" size="sm">
                <Timer className="h-3.5 w-3.5" />
                Study Timer
              </Button>
            </Link>
            <Link href="/github">
              <Button variant="primary" size="sm">
                <UploadCloud className="h-3.5 w-3.5" />
                PUSH TO GITHUB
              </Button>
            </Link>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 p-6">{children}</main>
      </div>
    </div>
  );
}
