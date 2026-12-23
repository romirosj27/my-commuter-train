import { weekdayOf } from "../live/clock.ts";
import type { DayTrain } from "../live/rtt";
import type { Tally, Usual } from "../live/types";

export const usualKey = (time: string, operatorCode: string) => `${time} ${operatorCode}`;

export interface PastDay {
  /** YYYY-MM-DD */
  date: string;
  trains: DayTrain[];
}

/** Platforms and train lengths change with the timetable, so only recent runs count. */
const RECENT_RUNS = 15;
const BAD_DELAY = 10;

function commonest<T>(values: T[]): [T | null, number] {
  const counts = new Map<T, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1])[0] ?? [null, 0];
}

/** Boils past days down to what each train normally does. */
export function summarise(days: PastDay[]): Record<string, Usual> {
  const groups = new Map<string, { date: string; train: DayTrain }[]>();
  const newestFirst = [...days].sort((a, b) => b.date.localeCompare(a.date));
  for (const { date, trains } of newestFirst) {
    for (const train of trains) {
      const key = usualKey(train.time, train.operatorCode);
      groups.set(key, [...(groups.get(key) ?? []), { date, train }]);
    }
  }

  const summary: Record<string, Usual> = {};
  for (const [key, all] of groups) {
    const recent = all.slice(0, RECENT_RUNS).map((a) => a.train);
    const known = recent.flatMap((t) => (t.platform ? [t.platform] : []));
    const [platform, platformRuns] = commonest(known);
    const [carriages] = commonest(recent.flatMap((t) => (t.carriages ? [t.carriages] : [])));

    const reliability: Record<number, Tally> = {};
    for (const { date, train } of all) {
      if (!train.cancelled && train.arrivedLate === null) continue; // Not recorded either way.
      const tally = (reliability[weekdayOf(date)] ??= { runs: 0, bad: 0 });
      tally.runs += 1;
      if (train.cancelled || train.arrivedLate! >= BAD_DELAY) tally.bad += 1;
    }
    summary[key] = { runs: known.length, platform, platformRuns, carriages, reliability };
  }
  return summary;
}
