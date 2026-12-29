/** Combines copies of the user's trips from different phones. Used by both the app and the server. */
import type { Journey } from "./journeys";

export interface Trips {
  journeys: Journey[];
  /** Trips the user removed, and when, so another phone's copy doesn't bring them back. */
  deleted: Record<string, number>;
}

export interface Backup extends Trips {
  /** Saved choices such as the route and ticket, as the phone stores them. */
  settings: Record<string, string>;
}

const MOST_TRIPS = 500;
const MOST_DELETED = 1000;

const isSetting = (key: string) => ["route", "ticket"].includes(key) || key.startsWith("stand:");
export const pickSettings = (all: Record<string, unknown>): Record<string, string> =>
  Object.fromEntries(
    Object.entries(all).filter((e): e is [string, string] => isSetting(e[0]) && typeof e[1] === "string"),
  );

const isTrip = (j: Journey | null) =>
  typeof j?.id === "string" && typeof j.departs === "string" && !Number.isNaN(Date.parse(j.departs));

/** Tidies whatever was sent or saved into a usable backup. */
export function readBackup(value: unknown): Backup {
  const b = (value ?? {}) as Partial<Backup>;
  return {
    journeys: Array.isArray(b.journeys) ? b.journeys.filter(isTrip) : [],
    deleted: Object.fromEntries(
      Object.entries(b.deleted ?? {}).filter(([, at]) => typeof at === "number"),
    ),
    settings: pickSettings(b.settings ?? {}),
  };
}

/** The copy changed last wins; if neither says, the one that knows how the trip ended. */
function newer(a: Journey, b: Journey): Journey {
  const gap = (b.changed ?? 0) - (a.changed ?? 0);
  if (gap) return gap > 0 ? b : a;
  return a.outcome === "pending" ? b : a;
}

export function mergeTrips(a: Trips, b: Trips): Trips {
  const deleted = { ...a.deleted };
  for (const [id, at] of Object.entries(b.deleted)) deleted[id] = Math.max(at, deleted[id] ?? 0);

  const trips = new Map(a.journeys.map((j) => [j.id, j]));
  for (const j of b.journeys) {
    const mine = trips.get(j.id);
    trips.set(j.id, mine ? newer(mine, j) : j);
  }
  return {
    // A trip added again after it was removed stays.
    journeys: [...trips.values()]
      .filter((j) => !(j.id in deleted) || (j.changed ?? 0) > deleted[j.id])
      .sort((x, y) => y.departs.localeCompare(x.departs))
      .slice(0, MOST_TRIPS),
    deleted: Object.fromEntries(
      Object.entries(deleted).sort((x, y) => y[1] - x[1]).slice(0, MOST_DELETED),
    ),
  };
}
