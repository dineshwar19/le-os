import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "LE OS — Learn Consistently. Track Intelligently. Grow Continuously.",
  description:
    "Personal Learning Management System for technical roadmaps, study sessions, knowledge management, Gemini AI coaching, spaced repetition, and GitHub learning journals.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
