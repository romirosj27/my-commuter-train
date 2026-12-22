import type { CallTime } from "./types";

const clock = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/London",
});

export const hhmm = (iso: string | null | undefined) =>
  iso ? clock.format(new Date(iso)) : "–";

export const best = (t: CallTime | null | undefined) => t?.live ?? t?.planned ?? null;

const minute = (iso: string) => Math.floor(Date.parse(iso) / 60_000);

/** Whole minutes late (negative = early), or null with no live time. */
export const lateBy = (t: CallTime | null | undefined) =>
  t?.live && t.planned ? minute(t.live) - minute(t.planned) : null;

export function punctuality(t: CallTime | null | undefined): string {
  const late = lateBy(t);
  if (late === null) return "No live report yet";
  if (late === 0) return "On time";
  return late > 0 ? `${late} min late` : `${-late} min early`;
}

export function duration(from: string | null, to: string | null): string | null {
  if (!from || !to) return null;
  const mins = minute(to) - minute(from);
  if (mins <= 0) return null;
  const h = Math.floor(mins / 60);
  return h ? `${h} hr ${mins % 60} min` : `${mins} min`;
}

export function countdown(iso: string, now: number): string {
  const mins = minute(iso) - Math.floor(now / 60_000);
  if (mins <= 0) return "Due to leave now";
  if (mins < 60) return `Leaves in ${mins} min`;
  return `Leaves in ${Math.floor(mins / 60)} hr ${mins % 60} min`;
}
