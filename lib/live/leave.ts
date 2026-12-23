/** When to set off for the station, and whether there's still time. */
import { best, lateBy } from "./format.ts";
import type { Train } from "./types";

const MINUTE = 60_000;
/** Doors close before departure, and nobody wants to arrive as they do. */
const SPARE = 2;
/** How much faster than the usual walk someone can go. */
const BRISK = 1.35;
const RUN = 2.2;
/** Don't mention it until it's nearly relevant. */
const SHOW_WITHIN = 120;

export interface Leave {
  pace: "wait" | "go" | "brisk" | "run" | "missed";
  /** When to set off at the usual pace. */
  by: string;
  /** Minutes until then. */
  spare: number;
  /** Minutes until the train leaves. */
  left: number;
  /** Extra time gained from the train being late. */
  extra: number;
}

export function whenToLeave(train: Train, walk: number, now: number): Leave | null {
  const leaves = best(train.departure);
  if (!walk || !leaves) return null;
  const departs = Date.parse(leaves);
  const by = departs - (walk + SPARE) * MINUTE;
  const spare = Math.floor((by - now) / MINUTE);
  if (spare > SHOW_WITHIN) return null;

  const left = Math.floor((departs - now) / MINUTE);
  const speed = left > 1 ? walk / (left - 1) : Infinity; // One minute kept back for the doors.
  const pace =
    spare > 0 ? "wait" : speed <= 1 ? "go" : speed <= BRISK ? "brisk" : speed <= RUN ? "run" : "missed";
  return {
    pace,
    by: new Date(by).toISOString(),
    spare,
    left,
    extra: Math.max(0, lateBy(train.departure) ?? 0),
  };
}
