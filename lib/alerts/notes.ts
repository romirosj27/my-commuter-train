/** What the evening email says. No I/O here, so it can be tested. */
import type { DayTrain } from "../live/rtt";
import { claimFrom, operators } from "../stations.ts";

/** Trains this close to the usual one are worth suggesting instead. */
const NEARBY_MINUTES = 60;

const minutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));

/** Null unless today's train was late enough to claim for. */
export function claimNote(train: DayTrain, title: string): string | null {
  const late = train.arrivedLate ?? 0;
  if (!train.cancelled && late < claimFrom(train.operatorCode)) return null;
  const url = operators.find((o) => o.code === train.operatorCode)?.claimUrl;
  return (
    `Today's ${title} ${train.cancelled ? "was cancelled" : `arrived ${late} min late`}. ` +
    `If it delayed you, you may be able to claim Delay Repay from ${train.operatorName}` +
    `${url ? `:\n${url}` : "."}`
  );
}

/** Null when tomorrow's train is planned to run as usual. */
export function tomorrowNote(day: DayTrain[], time: string, title: string): string | null {
  const usual = day.find((t) => t.time === time);
  if (usual && !usual.cancelled) return null;
  const nearby = day.filter(
    (t) => !t.cancelled && Math.abs(minutes(t.time) - minutes(time)) <= NEARBY_MINUTES,
  );
  return (
    `Tomorrow's ${title} ${usual ? "is cancelled" : "isn't in tomorrow's timetable"}.\n` +
    (nearby.length
      ? `Trains around that time:\n${nearby.map((t) => `${t.time} ${t.operatorName}`).join("\n")}`
      : "No direct trains are planned within an hour of it.")
  );
}
