import type { DayTrain } from "../live/rtt";
import type { Usual, UsualDay } from "../live/types";

export const usualKey = (time: string, operatorCode: string) => `${time} ${operatorCode}`;

function commonest<T>(values: T[]): [T | null, number] {
  const counts = new Map<T, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1])[0] ?? [null, 0];
}

/** Boils past days down to what each train normally does. */
export function summarise(days: DayTrain[][]): UsualDay {
  const groups = new Map<string, DayTrain[]>();
  for (const train of days.flat()) {
    const key = usualKey(train.time, train.operatorCode);
    groups.set(key, [...(groups.get(key) ?? []), train]);
  }
  const trains: Record<string, Usual> = {};
  for (const [key, all] of groups) {
    const known = all.flatMap((t) => (t.platform ? [t.platform] : []));
    const [platform, platformRuns] = commonest(known);
    const [carriages] = commonest(all.flatMap((t) => (t.carriages ? [t.carriages] : [])));
    trains[key] = { runs: known.length, platform, platformRuns, carriages };
  }
  return { days: days.length, trains };
}
