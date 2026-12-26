import { addDaysToKey } from "@/lib/time";

/**
 * Sustainable learning streak measured in calendar-day keys (YYYY-MM-DD in the user's zone).
 * Rest days bridge the streak without counting as activity. If today has no activity yet,
 * counting starts from yesterday so the streak doesn't vanish mid-day.
 */
export function calculateSustainableStreak(
  activeDateKeys: Set<string>,
  restDateKeys: Set<string>,
  todayKey: string,
  maxDays = 365
): number {
  let cursor = todayKey;
  if (!activeDateKeys.has(todayKey) && !restDateKeys.has(todayKey)) {
    cursor = addDaysToKey(todayKey, -1);
  }

  let streak = 0;
  for (let i = 0; i < maxDays; i++) {
    if (activeDateKeys.has(cursor)) {
      streak++;
    } else if (!restDateKeys.has(cursor)) {
      break;
    }
    cursor = addDaysToKey(cursor, -1);
  }
  return streak;
}
