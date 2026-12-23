/** What the commute costs. Kept on the phone. */
export const TICKETS = {
  day: { name: "A return for one day", weeks: 0 },
  flexi: { name: "Flexi Season, 8 days", weeks: 0 },
  week: { name: "A weekly season", weeks: 1 },
  month: { name: "A monthly season", weeks: 52 / 12 },
  year: { name: "An annual season", weeks: 46 }, // Allows six weeks of leave and bank holidays.
} as const;

export interface Ticket {
  kind: keyof typeof TICKETS;
  /** Pounds */
  price: number;
  daysPerWeek: number;
}

/** Cost of one single trip, counting there and back each day. */
export function perTrip({ kind, price, daysPerWeek }: Ticket): number {
  const days = kind === "day" ? 1 : kind === "flexi" ? 8 : TICKETS[kind].weeks * daysPerWeek;
  return price / (days * 2);
}

export const perYear = (t: Ticket) =>
  t.kind === "year" ? t.price : perTrip(t) * 2 * t.daysPerWeek * TICKETS.year.weeks;

export function readTicket(saved: unknown): Ticket | null {
  const t = saved as Ticket | null;
  return t && t.kind in TICKETS && t.price > 0 && t.daysPerWeek > 0 ? t : null;
}

const money = new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" });
export const pounds = (n: number) => money.format(n);
