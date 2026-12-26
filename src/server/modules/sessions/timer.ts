export interface TimerSnapshot {
  status: "ACTIVE" | "PAUSED" | "COMPLETED";
  accumulatedSeconds: number;
  lastResumedAt: Date;
}

/**
 * Longest stretch of uninterrupted running time that counts toward study time.
 * Protects analytics from a session that was left running (e.g. tab forgotten for days).
 */
export const MAX_UNBROKEN_SECONDS = 4 * 60 * 60;

/**
 * Server-authoritative elapsed seconds calculation resilient to browser reloads/sleep.
 */
export function computeElapsedSeconds(session: TimerSnapshot, now: Date = new Date()): number {
  if (session.status !== "ACTIVE") {
    return Math.max(0, session.accumulatedSeconds);
  }
  const rawDelta = Math.floor((now.getTime() - new Date(session.lastResumedAt).getTime()) / 1000);
  const deltaSeconds = Math.min(Math.max(0, rawDelta), MAX_UNBROKEN_SECONDS);
  return Math.max(0, session.accumulatedSeconds + deltaSeconds);
}
