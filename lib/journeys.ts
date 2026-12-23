/** The user's own trips. They stay on the phone: there are no accounts. */
import { addDays, londonDate } from "./live/clock.ts";
import { lateBy } from "./live/format.ts";
import type { CallTime, TrainDetail } from "./live/types";
import { claimFrom } from "./stations.ts";

export interface Journey {
  id: string;
  from: string;
  to: string;
  operatorCode: string;
  operatorName: string;
  departs: string;
  /** Timetabled arrival, if it was known. */
  due: string | null;
  outcome: "pending" | "arrived" | "cancelled" | "unknown";
  /** Minutes late on arrival. */
  late: number | null;
  claimed: boolean;
  /** Pounds paid back, once the user has entered it. */
  refund?: number;
}

const KEY = "journeys";

export function loadJourneys(): Journey[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "[]");
  } catch {
    return [];
  }
}

export const saveJourneys = (journeys: Journey[]) =>
  localStorage.setItem(KEY, JSON.stringify(journeys));

export function addJourney(journey: Journey) {
  const others = loadJourneys().filter((j) => j.id !== journey.id);
  saveJourneys(
    [...others, journey].sort((a, b) => b.departs.localeCompare(a.departs)).slice(0, 500),
  );
}

const DAY = 86_400_000;

/** Worth asking RTT how it ended: it should have arrived, and is recent enough to be on record. */
export const needsOutcome = (j: Journey, now: number) =>
  j.outcome === "pending" && Date.parse(j.due ?? j.departs) < now;

/** The trip under way: from two hours before it leaves until an hour after it should arrive. */
export function currentJourney(now: number, journeys = loadJourneys()): Journey | null {
  const HALF_HOUR = 1_800_000;
  return (
    journeys.find((j) => {
      const leaves = Date.parse(j.departs);
      const ends = (j.due ? Date.parse(j.due) : leaves + 4 * HALF_HOUR) + 2 * HALF_HOUR;
      return j.outcome === "pending" && now > leaves - 4 * HALF_HOUR && now < ends;
    }) ?? null
  );
}

/** Fills in how a trip ended, once RTT knows. */
export function settle(j: Journey, detail: TrainDetail | null, now: number): Journey {
  const stop = detail?.stops.findLast((s) => s.code === j.to);
  if (stop?.cancelled) return { ...j, outcome: "cancelled" };
  const arrival: CallTime | null = stop?.arrival ?? null;
  if (arrival?.happened) return { ...j, outcome: "arrived", late: lateBy(arrival) };
  // Some arrivals are never recorded, and RTT only keeps recent days.
  return now - Date.parse(j.departs) > DAY ? { ...j, outcome: "unknown" } : j;
}

export const canClaim = (j: Journey) =>
  j.outcome === "cancelled" ||
  (j.outcome === "arrived" && (j.late ?? 0) >= claimFrom(j.operatorCode));

/** Companies generally want claims within 28 days. */
export const claimBy = (j: Journey) => addDays(londonDate(Date.parse(j.departs)), 28);

/** Industry convention: under 5 minutes late counts as on time. */
const onTime = (j: Journey) => j.outcome === "arrived" && (j.late ?? 0) < 5;

export function stats(journeys: Journey[]) {
  const done = journeys
    .filter((j) => j.outcome === "arrived" || j.outcome === "cancelled")
    .sort((a, b) => b.departs.localeCompare(a.departs));
  const broken = done.findIndex((j) => !onTime(j));
  const streak = broken < 0 ? done.length : broken;

  const cancelled = done.filter((j) => j.outcome === "cancelled").map((j) => Date.parse(j.departs));
  const worstWeek = Math.max(
    0,
    ...cancelled.map((end) => cancelled.filter((t) => t <= end && t > end - 7 * DAY).length),
  );

  const badges: string[] = [];
  if (streak >= 5) badges.push(`On a roll: ${streak} on time in a row`);
  if (worstWeek >= 3) badges.push(`Survivor: ${worstWeek} cancellations in a week`);
  if (done.some((j) => (j.late ?? 0) >= 60)) badges.push("Patience of a saint: an hour late");
  for (const n of [100, 50, 10]) {
    if (done.length >= n) {
      badges.push(`Regular: ${n} trips`);
      break;
    }
  }
  return {
    trips: done.length,
    streak,
    minutesLost: done.reduce((sum, j) => sum + Math.max(0, j.late ?? 0), 0),
    moneyBack: journeys.reduce((sum, j) => sum + (j.refund ?? 0), 0),
    badges,
  };
}
