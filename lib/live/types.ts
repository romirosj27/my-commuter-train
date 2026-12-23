/** The app's own view of live train data. Everything RTT-specific stays in lib/live/rtt.ts. */

/** All times are absolute ISO 8601 instants. */
export interface CallTime {
  planned: string | null;
  /** Latest forecast, or the recorded time once `happened` is true. Null when there is no live data. */
  live: string | null;
  happened: boolean;
}

export interface Platform {
  name: string;
  changed: boolean;
  /** False while this is only the timetabled platform. */
  confirmed: boolean;
}

export interface Train {
  id: string;
  headcode: string | null;
  operatorCode: string;
  operatorName: string;
  /** Where the train itself terminates, which may be beyond the user's stop. */
  terminus: string;
  departure: CallTime;
  /** Null when the arrival lookup had no match for this train. */
  arrival: CallTime | null;
  platform: Platform | null;
  cancelled: boolean;
  /** The train runs, but no longer calls at the user's destination. */
  arrivalCancelled: boolean;
  reason: string | null;
  atPlatform: boolean;
  /** Null when the plan or the operator doesn't provide it. */
  carriages: number | null;
}

export interface Board {
  fetchedAt: string;
  /** True when the feed failed and this is the last good answer. */
  stale: boolean;
  trains: Train[];
}

export interface Stop {
  code: string;
  name: string;
  arrival: CallTime | null;
  departure: CallTime | null;
  platform: Platform | null;
  cancelled: boolean;
}

export interface TrainDetail {
  id: string;
  fetchedAt: string;
  stale: boolean;
  operatorName: string;
  headcode: string | null;
  reason: string | null;
  stops: Stop[];
}

/** The train that turns round to become the user's train. */
export interface Incoming {
  from: string;
  /** Where it turns round, which is where the user's train starts. */
  at: string;
  late: number | null;
  arrives: string;
  /** Minutes late the user's train is likely to start because of it. */
  knockOn: number;
}

/** What usually happens to one train, keyed in `UsualDay.trains` by usualKey(). */
export interface Usual {
  runs: number;
  platform: string | null;
  platformRuns: number;
  carriages: number | null;
}

export interface UsualDay {
  days: number;
  trains: Record<string, Usual>;
}

export type LiveErrorCode =
  | "not_configured"
  | "bad_request"
  | "auth"
  | "rate_limited"
  | "not_found"
  | "upstream";
