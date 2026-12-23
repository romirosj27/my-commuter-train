/** Finds where a train lost its time. */
import { hhmm, lateBy } from "./format.ts";
import type { CallTime, Cause, Stop } from "./types";

export interface Trip {
  stops: Stop[];
  reason: string | null;
}

/** Anything smaller is everyday wobble, not a cause. */
const WORTH_NAMING = 3;

export function traceStep(trip: Trip, hasEarlierTrain: boolean): Cause | null {
  const stops = trip.stops.filter((s) => !s.cancelled);
  const first = stops[0];
  if (!first?.departure) return null;

  // Recorded times only, except that a train yet to leave is judged by its forecast.
  const known = (t: CallTime | null) => (t?.happened ? lateBy(t) : null);
  const startLate = first.departure.happened ? known(first.departure) : lateBy(first.departure);
  const cause = {
    time: hhmm(first.departure.planned),
    from: first.name,
    reason: trip.reason,
    lost: null,
    inherited: null,
  };
  if (startLate === null) return cause;

  let worst = { minutes: 0, where: "" };
  let late = startLate;
  let lastPlace = first.name;
  for (const stop of stops.slice(1)) {
    const arrived = known(stop.arrival);
    if (arrived !== null) {
      if (arrived - late > worst.minutes) {
        worst = { minutes: arrived - late, where: `between ${lastPlace} and ${stop.name}` };
      }
      late = arrived;
    }
    const left = known(stop.departure);
    if (left !== null) {
      if (left - late > worst.minutes) worst = { minutes: left - late, where: `at ${stop.name}` };
      late = left;
    }
    if (arrived !== null || left !== null) lastPlace = stop.name;
  }

  const startedLate = startLate >= WORTH_NAMING && startLate >= worst.minutes;
  if (startedLate && hasEarlierTrain) return { ...cause, inherited: startLate };
  if (startedLate) return { ...cause, lost: { minutes: startLate, where: `before leaving ${first.name}` } };
  return { ...cause, lost: worst.minutes >= WORTH_NAMING ? worst : null };
}

/** The chain in plain words, the user's own train first. */
export function tellStory(causes: Cause[]): string[] {
  const story = causes.map((c, i) => {
    const who = i ? `The ${c.time} from ${c.from}` : "Your train";
    if (c.lost) return `${who} lost ${c.lost.minutes} min ${c.lost.where}.`;
    if (c.inherited) {
      return i
        ? `${who} also started ${c.inherited} min late, waiting for the train before it.`
        : `${who} starts at ${c.from}, ${c.inherited} min late, because the train that forms it was late.`;
    }
    return i ? `${who} came before it, but no clear delay was recorded there.` : "";
  });
  const last = causes.at(-1);
  if (last?.inherited) story.push("That's as far back as the records go.");
  if (last?.reason && causes.length > 1) story.push(last.reason);
  return story.filter(Boolean);
}
