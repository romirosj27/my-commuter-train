/** Calendar helpers in UK time, whatever time zone the server or phone is in. */
const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" });
const time = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/London",
  hour: "2-digit",
  minute: "2-digit",
});

/** YYYY-MM-DD */
export const londonDate = (ms: number) => day.format(ms);
/** HH:MM */
export const londonTime = (ms: number) => time.format(ms);

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** 0 (Sunday) to 6. */
export const weekdayOf = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay();
export const isWeekday = (date: string) => ![0, 6].includes(weekdayOf(date));
