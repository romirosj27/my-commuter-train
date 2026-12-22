// All quest windows run on Newcastle time. The UK clock is computed here rather than
// with Intl so the phone, the server and the tests always agree.
const HOUR = 3_600_000;
export const DAY = 24 * HOUR;

function lastSundayAt1am(year: number, month: number): number {
  const last = new Date(Date.UTC(year, month + 1, 0));
  return Date.UTC(year, month, last.getUTCDate() - last.getUTCDay(), 1);
}

export function ukOffset(t: number): number {
  const year = new Date(t).getUTCFullYear();
  return t >= lastSundayAt1am(year, 2) && t < lastSundayAt1am(year, 9) ? HOUR : 0;
}

/** Days since 1970-01-01 on the Newcastle calendar. */
export const dayNumber = (t: number) => Math.floor((t + ukOffset(t)) / DAY);
/** 0 = Sunday … 6 = Saturday */
export const weekday = (day: number) => (day + 4) % 7;
/** Weeks start on Monday. */
export const weekNumber = (t: number) => Math.floor((dayNumber(t) + 3) / 7);
/** The instant a Newcastle day begins. */
export const dayStart = (day: number) => day * DAY - ukOffset(day * DAY);

export type Cadence = 'daily' | 'weekly';

export function currentPeriod(cadence: Cadence, t: number): { key: string; endsAt: number } {
  if (cadence === 'daily') {
    const d = dayNumber(t);
    return { key: `d${d}`, endsAt: dayStart(d + 1) };
  }
  const w = weekNumber(t);
  return { key: `w${w}`, endsAt: dayStart((w + 1) * 7 - 3) };
}

export function formatLeft(ms: number): string {
  if (ms <= 0) return 'Ended';
  const hours = Math.floor(ms / HOUR);
  if (hours >= 48) return `${Math.floor(hours / 24)} days left`;
  if (hours >= 1) return `${hours} hr left`;
  return `${Math.max(1, Math.floor(ms / 60_000))} min left`;
}
