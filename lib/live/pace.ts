/** How often to ask for news. RTT's smaller plans allow 100 requests an hour and 1,000 a day. */
import { best } from "./format.ts";
import type { Train } from "./types";

const MINUTE = 60_000;

/** Every minute in the last ten before the next train leaves, when platforms and delays matter most. */
export function boardEvery(next: Train | undefined, now: number): number {
  const leaves = best(next?.departure);
  if (!leaves) return 5 * MINUTE;
  return Date.parse(leaves) - now <= 10 * MINUTE ? MINUTE : 3 * MINUTE;
}

/** On board: every minute near the user's stop. */
export function journeyEvery(minutesLeft: number | null, arrived: boolean): number {
  if (arrived) return 10 * MINUTE;
  return minutesLeft !== null && minutesLeft <= 15 ? MINUTE : 2 * MINUTE;
}

export interface Allowance {
  hourLeft: number | null;
  dayLeft: number | null;
  /** Share left of whichever limit is closest, 0 to 1. */
  share: number;
}

/** RTT reports what's left with every answer, including what other copies of the app have used. */
export function readAllowance(headers: Headers): Allowance {
  const read = (name: string, per: string) => {
    const value = headers.get(`X-RateLimit-${name}-${per}`);
    return value === null || value === "" || Number.isNaN(Number(value)) ? null : Number(value);
  };
  const shares = ["Hour", "Day"].map((per) => {
    const left = read("Remaining", per);
    const limit = read("Limit", per);
    return left === null || !limit ? 1 : left / limit;
  });
  return { hourLeft: read("Remaining", "Hour"), dayLeft: read("Remaining", "Day"), share: Math.min(...shares) };
}

/** Reuse answers for longer as the allowance runs down, so live times slow rather than stop. */
export const stretch = ({ share }: Allowance) => (share < 0.1 ? 6 : share < 0.3 ? 3 : 1);
