/**
 * Calendar-day helpers. All "day" logic in the app goes through these so that
 * a user's local day boundaries are respected regardless of the server's TZ.
 *
 * Day keys are `YYYY-MM-DD` strings in the user's IANA time zone.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

export function isValidTimeZone(tz: string | null | undefined): tz is string {
  if (!tz) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function resolveTimeZone(tz: string | null | undefined): string {
  return isValidTimeZone(tz) ? tz : "UTC";
}

/** Returns the calendar date (YYYY-MM-DD) of `date` as seen in `timeZone`. */
export function toDateKey(date: Date = new Date(), timeZone: string = "UTC"): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: resolveTimeZone(timeZone),
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "00";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/** Adds (or subtracts) calendar days to a YYYY-MM-DD key. DST-safe: pure calendar math. */
export function addDaysToKey(dateKey: string, days: number): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + days));
  return date.toISOString().slice(0, 10);
}

/** Short weekday name ("Mon") for a YYYY-MM-DD key. Independent of server locale/TZ. */
export function weekdayLabel(dateKey: string): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", {
    weekday: "short",
    timeZone: "UTC",
  });
}

/** Offset (ms) of `timeZone` from UTC at the instant `at`: local = utc + offset. */
function zoneOffsetMs(at: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(at);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  const truncated = Math.floor(at.getTime() / 1000) * 1000;
  return asUtc - truncated;
}

/**
 * Returns the UTC instants that bound a calendar day in `timeZone`:
 * `start` inclusive, `end` exclusive. Handles DST transitions.
 */
export function dayBoundsInZone(dateKey: string, timeZone: string): { start: Date; end: Date } {
  const tz = resolveTimeZone(timeZone);
  const [y, m, d] = dateKey.split("-").map(Number);
  const localMidnightAsUtc = Date.UTC(y, m - 1, d);

  const startGuess = localMidnightAsUtc - zoneOffsetMs(new Date(localMidnightAsUtc), tz);
  // Re-evaluate the offset at the guessed instant to correct for DST shifts.
  const start = localMidnightAsUtc - zoneOffsetMs(new Date(startGuess), tz);

  const nextMidnightAsUtc = localMidnightAsUtc + DAY_MS;
  const endGuess = nextMidnightAsUtc - zoneOffsetMs(new Date(nextMidnightAsUtc), tz);
  const end = nextMidnightAsUtc - zoneOffsetMs(new Date(endGuess), tz);

  return { start: new Date(start), end: new Date(end) };
}

/** Start instant (inclusive) of the calendar day `dateKey` in `timeZone`. */
export function dayStartInZone(dateKey: string, timeZone: string): Date {
  return dayBoundsInZone(dateKey, timeZone).start;
}
