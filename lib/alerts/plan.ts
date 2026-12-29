/** Which trains to watch and when. No I/O here, so it can be tested. */
import { londonDate, weekdayOf } from "../live/clock.ts";
import { stations } from "../stations.ts";
import type { Watch } from "./decide.ts";

export interface AlertPlan {
  trains: Watch[];
  /** YYYY-MM-DD, the first day alerts start again, or null when they aren't paused. */
  backOn: string | null;
}

export const WEEKDAYS = [1, 2, 3, 4, 5];
/** Each train watched costs requests from a limited allowance. */
export const MOST_TRAINS = 6;

const known = (code: unknown) => stations.some((s) => s.code === code);
const isDate = (value: unknown): value is string =>
  typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));

/** Checks what the app sent. Throws with a message for the user. */
export function readPlan(value: unknown): AlertPlan {
  const { trains, backOn } = (value ?? {}) as Partial<AlertPlan>;
  if (!Array.isArray(trains)) throw new Error("Those alert settings can't be read.");

  const merged = new Map<string, Watch>();
  for (const { from, to, time, days } of trains) {
    if (!known(from) || !known(to) || from === to) throw new Error("Choose two different stations.");
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(String(time))) throw new Error("Choose a time.");
    const picked = WEEKDAYS.filter((d) => Array.isArray(days) && days.includes(d));
    if (!picked.length) throw new Error("Choose at least one day.");
    const id = `${from}-${to} ${time}`;
    const before = merged.get(id)?.days ?? [];
    merged.set(id, { from, to, time, days: WEEKDAYS.filter((d) => picked.includes(d) || before.includes(d)) });
  }
  if (merged.size > MOST_TRAINS) throw new Error(`You can watch up to ${MOST_TRAINS} trains.`);
  return {
    trains: [...merged.values()].sort((a, b) => a.time.localeCompare(b.time)),
    backOn: isDate(backOn) ? backOn : null,
  };
}

const paused = (plan: AlertPlan, date: string) => plan.backOn !== null && date < plan.backOn;

/** The trains to watch on a date: none while paused. */
export const trainsOn = (plan: AlertPlan, date: string): Watch[] =>
  paused(plan, date) ? [] : plan.trains.filter((t) => t.days.includes(weekdayOf(date)));

export const isPaused = (plan: AlertPlan, now: number) => paused(plan, londonDate(now));

const NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const daysText = (days: number[]) =>
  days.length === 5 ? "Monday to Friday" : days.map((d) => NAMES[d]).join(", ");
