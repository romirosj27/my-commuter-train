import { lateBy } from "../live/format.ts";
import type { Incoming, Tally, Train, Usual, UsualDay } from "../live/types";

export const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** Fewer runs than this says more about luck than about the train. */
const ENOUGH = 4;

const add = (tallies: Tally[]): Tally =>
  tallies.reduce((a, b) => ({ runs: a.runs + b.runs, bad: a.bad + b.bad }), { runs: 0, bad: 0 });

export interface Odds {
  level: "risky" | "mixed" | "good";
  text: string;
}

/** What the train's record and its incoming train say about today. Null without enough to go on. */
export function delayOdds(
  train: Train,
  usual: Usual | undefined,
  incoming: Incoming | null,
  weekday: number,
): Odds | null {
  if ((lateBy(train.departure) ?? 0) >= 5) return null; // No longer a matter of odds.
  const sameDay = usual?.reliability[weekday] ?? { runs: 0, bad: 0 };
  const all = add(Object.values(usual?.reliability ?? {}));
  const [tally, name] =
    sameDay.runs >= ENOUGH ? [sameDay, `${DAY_NAMES[weekday]}s`] : [all, "weekdays"];
  const inboundLate = (incoming?.knockOn ?? 0) >= 5;
  if (tally.runs < ENOUGH) {
    return inboundLate ? { level: "risky", text: "Its incoming train is running late." } : null;
  }

  const share = tally.bad / tally.runs;
  const record = tally.bad
    ? `10+ min late or cancelled on ${tally.bad} of the last ${tally.runs} ${name}`
    : `No bad delays on the last ${tally.runs} ${name}`;
  if (inboundLate) {
    return { level: "risky", text: `${record}, ${tally.bad ? "and" : "but"} today its incoming train is late.` };
  }
  return { level: share >= 0.4 ? "risky" : share >= 0.15 ? "mixed" : "good", text: `${record}.` };
}

export interface DayScore extends Tally {
  weekday: number;
  name: string;
}

/** Each weekday's record, from trains to work before noon and home after it. */
export function dayScores(out: UsualDay, back: UsualDay, operator: string): DayScore[] {
  const pick = (day: UsualDay, morning: boolean) =>
    Object.entries(day.trains)
      .filter(([key]) => {
        const [time, code] = key.split(" ");
        return (!operator || code === operator) && time < "12:00" === morning;
      })
      .map(([, usual]) => usual.reliability);
  const all = [...pick(out, true), ...pick(back, false)];
  return [1, 2, 3, 4, 5].map((weekday) => ({
    weekday,
    name: DAY_NAMES[weekday],
    ...add(all.map((r) => r[weekday] ?? { runs: 0, bad: 0 })),
  }));
}

/** Best day first, or null until every weekday has a fair number of trains behind it. */
export function rankDays(scores: DayScore[]): DayScore[] | null {
  const FAIR = 8;
  if (scores.some((s) => s.runs < FAIR)) return null;
  return [...scores].sort((a, b) => a.bad / a.runs - b.bad / b.runs);
}

/** Names a best or worst day only when it stands alone. */
export function verdict(ranked: DayScore[]): string {
  const share = (d: DayScore) => d.bad / d.runs;
  const only = (day: DayScore) => ranked.filter((d) => share(d) === share(day)).length === 1;
  const best = ranked[0];
  const worst = ranked[ranked.length - 1];
  if (only(best) && only(worst)) {
    return `${best.name} has been the most reliable, ${worst.name} the least.`;
  }
  if (only(best)) return `${best.name} has been the most reliable.`;
  if (only(worst)) return `Avoid ${worst.name} if you can: it has been the least reliable.`;
  return "No single day stands out.";
}
