/** Picking out the worst delays. No I/O here, so it can be tested. */
import { londonDate } from "../live/clock.ts";
import type { Delay, RegionDelay } from "../live/types.ts";
import { REGIONS } from "./regions.ts";

/** Trains after midnight belong to the evening before, so the day starts at 2am. */
export const DAY_STARTS = "02:00";
export const railDay = (now: number) => londonDate(now - 2 * 3_600_000);

/** Smaller delays aren't worth a headline. */
const WORTH_SHOWING = 5;

/** What was found at a station, and when it was last checked. */
export interface StationCheck {
  code: string;
  at: number;
  worst: Delay | null;
}

/** Every region, worst first. */
export function byRegion(checks: StationCheck[]): RegionDelay[] {
  return REGIONS.map((region): RegionDelay => {
    const found = checks.filter((c) => region.stations.some(([code]) => code === c.code));
    const [worst] = found
      .flatMap((c) => (c.worst && c.worst.late >= WORTH_SHOWING ? [c.worst] : []))
      .sort((a, b) => b.late - a.late);
    return {
      region: region.name,
      worst: worst ?? null,
      // Only as fresh as the station checked longest ago.
      checkedAt:
        found.length === region.stations.length
          ? new Date(Math.min(...found.map((c) => c.at))).toISOString()
          : null,
    };
  }).sort((a, b) => (b.worst?.late ?? -1) - (a.worst?.late ?? -1));
}
