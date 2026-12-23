import { best, lateBy } from "./format.ts";
import type { Train } from "./types";

/** A delay this long makes it worth looking at other trains. */
const BAD_DELAY = 10;

/** Still catchable: not recorded as gone, and not more than two minutes past its latest time. */
export function upcoming(train: Train, now: number): boolean {
  const leaves = best(train.departure);
  if (train.departure.happened || !leaves) return false;
  return Date.parse(leaves) > now - 2 * 60_000;
}

export const runs = (t: Train) => !t.cancelled && !t.arrivalCancelled;

/** The catchable train that arrives first. Trains with no known arrival come last. */
export function quickest(trains: Train[], now: number): Train | null {
  const rank = (t: Train) => `${best(t.arrival) ?? "9"} ${best(t.departure)}`;
  return (
    trains
      .filter((t) => runs(t) && upcoming(t, now))
      .sort((a, b) => rank(a).localeCompare(rank(b)))[0] ?? null
  );
}

export const isTrouble = (t: Train) => !runs(t) || (lateBy(t.departure) ?? 0) >= BAD_DELAY;

export interface PlanB {
  problem: Train;
  /** Null when nothing else is running soon; the same as `problem` when waiting is quickest. */
  plan: Train | null;
}

/** Looks at the user's first train and, if it is in trouble, finds the quickest way there. */
export function planB(trains: Train[], operator: string, now: number): PlanB | null {
  const first = trains
    .filter((t) => upcoming(t, now) && (!operator || t.operatorCode === operator))
    .sort((a, b) => (a.departure.planned ?? "").localeCompare(b.departure.planned ?? ""))[0];
  return first && isTrouble(first) ? { problem: first, plan: quickest(trains, now) } : null;
}

/** The last train still running, and any later ones that were cancelled. */
export function lastTrain(trains: Train[], operator: string, now: number) {
  const mine = trains
    .filter((t) => upcoming(t, now) && (!operator || t.operatorCode === operator))
    .sort((a, b) => (a.departure.planned ?? "").localeCompare(b.departure.planned ?? ""));
  const index = mine.findLastIndex(runs);
  return { last: mine[index] ?? null, cancelledAfter: mine.slice(index + 1) };
}
