import { londonDate, londonTime } from "./live/clock.ts";

export interface Route {
  home: string;
  work: string;
  /** Operator code, or "" for any operator. */
  operator: string;
  /** Show the way home from midday. */
  auto: boolean;
  /** Minutes on foot (or however they travel) to each station; 0 if not set. */
  walkHome: number;
  walkWork: number;
}

/** A tap on the swap button. It lasts until the next half day, or for good if `auto` is off. */
export interface Swap {
  until: string;
  homeward: boolean;
}

export const DEFAULT_ROUTE: Route = { home: "NCL", work: "YRK", operator: "TP", auto: true, walkHome: 0, walkWork: 0 };

const halfDay = (route: Route, now: number) =>
  route.auto ? `${londonDate(now)} ${londonTime(now) < "12:00" ? "am" : "pm"}` : "always";

export function isHomeward(route: Route, swap: Swap | null, now: number): boolean {
  if (swap?.until === halfDay(route, now)) return swap.homeward;
  return route.auto && londonTime(now) >= "12:00";
}

export const swapDirection = (route: Route, swap: Swap | null, now: number): Swap => ({
  until: halfDay(route, now),
  homeward: !isHomeward(route, swap, now),
});

/** Accepts settings saved by the first version of the app, which stored { from, to, operator }. */
export function readRoute(saved: unknown): Route {
  const s = (saved ?? {}) as Partial<Route> & { from?: string; to?: string };
  const home = s.home ?? s.from;
  const work = s.work ?? s.to;
  if (!home || !work) return DEFAULT_ROUTE;
  return {
    home,
    work,
    operator: s.operator ?? DEFAULT_ROUTE.operator,
    auto: s.auto ?? DEFAULT_ROUTE.auto,
    walkHome: s.walkHome ?? 0,
    walkWork: s.walkWork ?? 0,
  };
}
