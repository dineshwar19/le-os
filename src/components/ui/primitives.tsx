"use client";

import React from "react";
import { cn } from "@/lib/utils";

export function Card({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "rounded-lg border bg-[var(--bg-surface)] p-4 transition-colors",
        className
      )}
    >
      {children}
    </div>
  );
}

export function Button({
  variant = "primary",
  size = "md",
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md";
}) {
  const variants = {
    primary: "bg-[var(--accent-primary)] text-white hover:bg-[var(--accent-hover)] border-transparent",
    secondary:
      "bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:opacity-90 border-[var(--border-subtle)]",
    ghost: "bg-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] border-transparent",
    danger: "bg-red-500/15 text-red-400 hover:bg-red-500/25 border-red-500/30",
  };
  const sizes = {
    sm: "px-2.5 py-1.5 text-xs",
    md: "px-3.5 py-2 text-sm",
  };

  return (
    <button
      {...props}
      className={cn(
        "inline-flex items-center justify-center gap-1.5 rounded-md border font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer",
        variants[variant],
        sizes[size],
        className
      )}
    />
  );
}

export function Input({ className, ...props }: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={cn(
        "w-full rounded-md border bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:outline-none focus:ring-1 focus:ring-[var(--accent-primary)]",
        className
      )}
    />
  );
}

export function Textarea({
  className,
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      {...props}
      className={cn(
        "w-full rounded-md border bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:outline-none focus:ring-1 focus:ring-[var(--accent-primary)]",
        className
      )}
    />
  );
}

export function ProgressBar({ percent, className }: { percent: number; className?: string }) {
  const clamped = Math.min(100, Math.max(0, percent));
  return (
    <div className={cn("h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]", className)}>
      <div
        className="h-full rounded-full bg-[var(--accent-primary)] transition-all duration-300"
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    NOT_STARTED: "bg-zinc-500/15 text-zinc-400 border-zinc-500/30",
    IN_PROGRESS: "bg-sky-500/15 text-sky-400 border-sky-500/30",
    COMPLETED: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
    NEEDS_REVISION: "bg-amber-500/15 text-amber-400 border-amber-500/30",
    ON_HOLD: "bg-zinc-700/25 text-zinc-400 border-zinc-600/30",
    PLANNING: "bg-indigo-500/15 text-indigo-400 border-indigo-500/30",
    SUCCESS: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
    FAILED: "bg-red-500/15 text-red-400 border-red-500/30",
    PENDING: "bg-amber-500/15 text-amber-400 border-amber-500/30",
  };

  return (
    <span
      className={cn(
        "inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-medium tracking-wide",
        styles[status] ?? styles.NOT_STARTED
      )}
    >
      {status.replace(/_/g, " ")}
    </span>
  );
}

export function MarkdownPreview({ content }: { content: string }) {
  // Lightweight, safe Markdown renderer for headings, code fences, bullets, inline code, bold
  const blocks = content.split(/(```[\s\S]*?```)/g);
  return (
    <div className="space-y-3 text-sm leading-relaxed text-[var(--text-primary)]">
      {blocks.map((block, idx) => {
        if (block.startsWith("```") && block.endsWith("```")) {
          const lines = block.slice(3, -3).split("\n");
          const lang = lines[0]?.trim() || "code";
          const code = lines.slice(1).join("\n");
          return (
            <div key={idx} className="overflow-x-auto rounded-md border bg-[var(--bg-canvas)]">
              <div className="border-b px-3 py-1 text-[11px] font-mono-nums text-[var(--text-secondary)]">
                {lang}
              </div>
              <pre className="p-3 text-xs font-mono-nums leading-relaxed">
                <code>{code}</code>
              </pre>
            </div>
          );
        }

        return block.split("\n").map((line, lIdx) => {
          const key = `${idx}-${lIdx}`;
          if (line.startsWith("### ")) {
            return (
              <h3 key={key} className="pt-2 text-base font-semibold">
                {line.slice(4)}
              </h3>
            );
          }
          if (line.startsWith("## ")) {
            return (
              <h2 key={key} className="border-b pb-1 pt-3 text-lg font-semibold">
                {line.slice(3)}
              </h2>
            );
          }
          if (line.startsWith("# ")) {
            return (
              <h1 key={key} className="pt-2 text-xl font-bold">
                {line.slice(2)}
              </h1>
            );
          }
          if (line.startsWith("- ") || line.startsWith("* ")) {
            return (
              <li key={key} className="ml-5 list-disc text-[var(--text-secondary)]">
                <span className="text-[var(--text-primary)]">{line.slice(2)}</span>
              </li>
            );
          }
          if (line.trim() === "") return <div key={key} className="h-1" />;
          return (
            <p key={key} className="text-[var(--text-primary)]">
              {line}
            </p>
          );
        });
      })}
    </div>
  );
}
