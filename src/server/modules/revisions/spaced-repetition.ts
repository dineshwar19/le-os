export const BASE_INTERVALS_DAYS = [1, 3, 7, 14, 30] as const;

export type ReviewRating = "AGAIN" | "HARD" | "GOOD" | "EASY";

export interface RepetitionState {
  stageIndex: number;
  easeFactor: number;
  intervalDays: number;
  lapses: number;
}

export interface NextRepetitionResult extends RepetitionState {
  nextReviewAt: Date;
}

/**
 * Adaptive spaced repetition anchored on initial intervals: 1d, 3d, 7d, 14d, 30d.
 * After stage 4 (30d), intervals expand multiplicatively by easeFactor.
 */
export function computeNextRevision(
  current: RepetitionState,
  rating: ReviewRating,
  now: Date = new Date()
): NextRepetitionResult {
  let { stageIndex, easeFactor, intervalDays, lapses } = current;

  if (rating === "AGAIN") {
    stageIndex = 0;
    intervalDays = BASE_INTERVALS_DAYS[0];
    easeFactor = Math.max(1.3, Number((easeFactor - 0.2).toFixed(2)));
    lapses += 1;
  } else if (rating === "HARD") {
    stageIndex = Math.max(0, stageIndex);
    intervalDays =
      stageIndex < BASE_INTERVALS_DAYS.length
        ? Math.max(1, Math.round(BASE_INTERVALS_DAYS[stageIndex] * 0.8))
        : Math.max(1, Math.round(intervalDays * 1.1));
    easeFactor = Math.max(1.3, Number((easeFactor - 0.1).toFixed(2)));
  } else if (rating === "GOOD") {
    const nextStage = stageIndex + 1;
    if (nextStage < BASE_INTERVALS_DAYS.length) {
      intervalDays = BASE_INTERVALS_DAYS[nextStage];
      stageIndex = nextStage;
    } else {
      intervalDays = Math.round(Math.max(30, intervalDays) * easeFactor);
      stageIndex = nextStage;
    }
  } else if (rating === "EASY") {
    const nextStage = stageIndex + 2;
    easeFactor = Math.min(3.0, Number((easeFactor + 0.15).toFixed(2)));
    if (nextStage < BASE_INTERVALS_DAYS.length) {
      intervalDays = BASE_INTERVALS_DAYS[nextStage];
      stageIndex = nextStage;
    } else {
      intervalDays = Math.round(Math.max(30, intervalDays) * (easeFactor + 0.2));
      stageIndex = nextStage;
    }
  }

  const nextReviewAt = new Date(now.getTime() + intervalDays * 24 * 60 * 60 * 1000);
  return { stageIndex, easeFactor, intervalDays, lapses, nextReviewAt };
}

export function ratingFromQuizScore(scorePercent: number): ReviewRating {
  if (scorePercent < 50) return "AGAIN";
  if (scorePercent < 75) return "HARD";
  if (scorePercent < 92) return "GOOD";
  return "EASY";
}
