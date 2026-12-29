/** Counting how each hour went at a station. No I/O here, so it can be tested. */
import { londonTime } from "../live/clock.ts";
import type { Delay, HourCount, Level, StationOnMap } from "../live/types.ts";

/** A train that has been due at a station. `late` is null if it was cancelled. */
export interface SeenTrain {
  id: string;
  operatorName: string;
  from: string | null;
  to: string;
  planned: string;
  late: number | null;
  reason: string | null;
}

export interface StationDay {
  worst: Delay | null;
  hours: HourCount[];
  /** The hour before the check. */
  latest: HourCount;
  /** The most disrupted few of each hour. */
  trains: SeenTrain[];
  cause: string | null;
}

/** The industry counts most trains as on time up to this late. */
const LATE = 5;
const EACH_HOUR = 4;
/** A cancellation is about as bad as an hour's delay when ranking trains. */
const badness = (t: SeenTrain) => t.late ?? 60;
const isDisrupted = (t: SeenTrain) => badness(t) >= LATE;

/** The hour a train was due, counting on past midnight: 1am is 25. */
export function hourOf(at: number): number {
  const hour = Number(londonTime(at).slice(0, 2));
  return hour < 2 ? hour + 24 : hour;
}

const count = (hour: number, trains: SeenTrain[]): HourCount => ({
  hour,
  trains: trains.length,
  late: trains.filter((t) => t.late !== null && t.late >= LATE).length,
  cancelled: trains.filter((t) => t.late === null).length,
});

export function tally(seen: SeenTrain[], now: number): Omit<StationDay, "worst"> {
  const byHour = new Map<number, SeenTrain[]>();
  for (const t of seen) {
    const hour = hourOf(Date.parse(t.planned));
    byHour.set(hour, [...(byHour.get(hour) ?? []), t]);
  }
  const hours = [...byHour].sort(([a], [b]) => a - b);
  const reasons = new Map<string, number>();
  for (const { reason } of seen.filter(isDisrupted)) {
    if (reason) reasons.set(reason, (reasons.get(reason) ?? 0) + 1);
  }
  return {
    hours: hours.map(([hour, trains]) => count(hour, trains)),
    latest: count(hourOf(now), seen.filter((t) => Date.parse(t.planned) > now - 3_600_000)),
    trains: hours.flatMap(([, trains]) =>
      trains.filter(isDisrupted).sort((a, b) => badness(b) - badness(a)).slice(0, EACH_HOUR),
    ),
    cause: [...reasons].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null,
  };
}

/** One bad train in a quiet hour is a wobble, not a meltdown. */
export function levelOf(c: HourCount | null | undefined): Level {
  if (!c?.trains) return "none";
  const disrupted = c.late + c.cancelled;
  const share = disrupted / c.trains;
  if (share >= 0.4 && disrupted >= 2) return "bad";
  return share >= 0.2 ? "some" : "good";
}

/** After this long without a check, "latest" would be misleading. */
const TOO_OLD = 150 * 60_000;

/** What happened at a station in an hour, or lately if that's null. */
export function countAt(s: StationOnMap, hour: number | null, now: number): HourCount | null {
  if (!s.checkedAt) return null;
  if (hour !== null) return s.hours.find((h) => h.hour === hour) ?? null;
  return now - Date.parse(s.checkedAt) < TOO_OLD ? s.latest : null;
}
