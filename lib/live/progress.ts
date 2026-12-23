import { best } from "./format.ts";
import type { Stop } from "./types";

export const reached = (s: Stop) => Boolean(s.arrival?.happened || s.departure?.happened);

export function whereIsIt(stops: Stop[]): string {
  const running = stops.filter((s) => !s.cancelled);
  const last = running.findLastIndex(reached);
  if (last < 0) return running.length ? `Not yet left ${running[0].name}` : "This train is cancelled";
  const here = running[last];
  const next = running[last + 1];
  if (!next) return `Arrived at ${here.name}`;
  return here.departure?.happened ? `Between ${here.name} and ${next.name}` : `At ${here.name}`;
}

export type Stage = "waiting" | "travelling" | "get-ready" | "arrived" | "cancelled" | "unknown";

export interface Progress {
  stage: Stage;
  start: Stop | null;
  end: Stop | null;
  next: Stop | null;
  /** Stops still to make before the user's. */
  stopsBefore: number;
}

/** Minutes out from the user's stop at which to start gathering bags. */
const GET_READY = 5;

/** Where the user is on their part of the journey. */
export function progress(stops: Stop[], from: string, to: string, now: number): Progress {
  const a = stops.findIndex((s) => s.code === from);
  const b = stops.findIndex((s, i) => i > a && s.code === to);
  const none = { start: stops[a] ?? null, end: stops[b] ?? null, next: null, stopsBefore: 0 };
  if (a < 0 || b < 0) return { ...none, stage: "unknown" };
  if (stops[b].cancelled || stops[a].cancelled) return { ...none, stage: "cancelled" };

  const latest = stops.findLastIndex(reached);
  if (latest >= b) return { ...none, stage: "arrived" };
  if (latest < a || (latest === a && !stops[a].departure?.happened)) {
    return { ...none, stage: "waiting" };
  }
  const ahead = stops.slice(latest + 1, b + 1).filter((s) => !s.cancelled);
  const eta = best(stops[b].arrival ?? stops[b].departure);
  const soon = Boolean(eta) && Date.parse(eta!) - now <= GET_READY * 60_000;
  return {
    ...none,
    stage: soon ? "get-ready" : "travelling",
    next: ahead[0],
    stopsBefore: ahead.length - 1,
  };
}
