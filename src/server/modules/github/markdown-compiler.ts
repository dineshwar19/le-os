import { sha256Hex } from "@/server/core/crypto";
import { slugify } from "@/lib/utils";
import type { SyncFilePayload } from "@/server/db/schema";

export const README_START_MARKER = "<!-- LEARNING_OS:START -->";
export const README_END_MARKER = "<!-- LEARNING_OS:END -->";

export interface DailyJournalInput {
  dateKey: string; // YYYY-MM-DD
  totalStudySeconds: number;
  learningPaths: string[];
  completedTopics: Array<{ title: string; pathSlug: string }>;
  conceptsLearned: string[];
  practicalWork: string[];
  challenges: string[];
  keyTakeaways: string[];
  nextSteps: string[];
  notes: Array<{
    title: string;
    contentMarkdown: string;
    pathSlug: string;
    publishToGithub: boolean;
  }>;
  existingReadme?: string | null;
  baseFolder?: string;
}

export function compileDailyLogMarkdown(input: DailyJournalInput): string {
  const hours = (input.totalStudySeconds / 3600).toFixed(2);
  const pathsList = input.learningPaths.length > 0 ? input.learningPaths.join(", ") : "Self-directed study";
  const completedList =
    input.completedTopics.length > 0
      ? input.completedTopics.map((t) => t.title).join(", ")
      : "In-progress study";

  const bulletize = (items: string[], fallback: string) =>
    items.length > 0 ? items.map((i) => `- ${i.trim()}`).join("\n") : `- ${fallback}`;

  return [
    `# Daily Learning Journal — ${input.dateKey}`,
    "",
    "## Learning Summary",
    "",
    `- **Total study time:** ${hours} hours`,
    `- **Learning paths:** ${pathsList}`,
    `- **Completed topics:** ${completedList}`,
    "",
    "## Concepts Learned",
    "",
    bulletize(input.conceptsLearned, "Reviewed foundational material and refined mental models."),
    "",
    "## Practical Implementation",
    "",
    bulletize(input.practicalWork, "Applied concepts through notes, code snippets, or exercises."),
    "",
    "## Challenges",
    "",
    bulletize(input.challenges, "No major blockers logged today."),
    "",
    "## Key Takeaways",
    "",
    bulletize(input.keyTakeaways, "Maintained steady consistency."),
    "",
    "## Next Steps",
    "",
    bulletize(input.nextSteps, "Continue next pending learning chunk and complete due revisions."),
    "",
  ].join("\n");
}

export function updateReadmeWithMarkers(
  existingReadme: string | null | undefined,
  summaryEntry: string
): string {
  const generatedBlock = `${README_START_MARKER}\n${summaryEntry}\n${README_END_MARKER}`;

  if (!existingReadme || existingReadme.trim().length === 0) {
    return `# My Learning Journey\n\nAutomated learning log managed by **LE OS**.\n\n${generatedBlock}\n`;
  }

  const startIdx = existingReadme.indexOf(README_START_MARKER);
  const endIdx = existingReadme.indexOf(README_END_MARKER);

  if (startIdx !== -1 && endIdx !== -1 && endIdx > startIdx) {
    const before = existingReadme.slice(0, startIdx);
    const after = existingReadme.slice(endIdx + README_END_MARKER.length);
    return `${before}${generatedBlock}${after}`;
  }

  return `${existingReadme.trimEnd()}\n\n${generatedBlock}\n`;
}

export function compileSyncBundle(input: DailyJournalInput): {
  files: SyncFilePayload[];
  contentHash: string;
  suggestedCommitMessage: string;
} {
  const prefix = input.baseFolder ? `${input.baseFolder.replace(/^\/+|\/+$/g, "")}/` : "";
  const files: SyncFilePayload[] = [];

  // 1. Daily learning journal
  const dailyLogPath = `${prefix}daily-logs/${input.dateKey}.md`;
  files.push({
    path: dailyLogPath,
    content: compileDailyLogMarkdown(input),
  });

  // 2. Opted-in public notes ONLY (never leak private notes)
  for (const note of input.notes) {
    if (!note.publishToGithub) continue;
    const folder = slugify(note.pathSlug || "general");
    const fileSlug = slugify(note.title);
    files.push({
      path: `${prefix}${folder}/${fileSlug}.md`,
      content: `# ${note.title}\n\n${note.contentMarkdown.trim()}\n`,
    });
  }

  // 3. Preserve custom README while updating managed section
  const hours = (input.totalStudySeconds / 3600).toFixed(1);
  const readmeSection = [
    "## Latest Sync",
    "",
    `- **Last Updated:** ${input.dateKey}`,
    `- **Latest Daily Log:** [${input.dateKey}](./${dailyLogPath}) (${hours}h)`,
    `- **Active Paths:** ${input.learningPaths.join(", ") || "General"}`,
  ].join("\n");

  files.push({
    path: `${prefix}README.md`,
    content: updateReadmeWithMarkers(input.existingReadme, readmeSection),
  });

  const normalizedForHash = JSON.stringify(
    files.map((f) => ({ path: f.path, content: f.content })).sort((a, b) => a.path.localeCompare(b.path))
  );

  const topicSuffix =
    input.completedTopics.length > 0
      ? ` — ${input.completedTopics.map((t) => t.title).slice(0, 2).join(", ")}`
      : "";

  return {
    files,
    contentHash: sha256Hex(normalizedForHash),
    suggestedCommitMessage: `docs(learning-log): ${input.dateKey}${topicSuffix}`,
  };
}
