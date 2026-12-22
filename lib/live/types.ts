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

export type LiveErrorCode =
  | "not_configured"
  | "bad_request"
  | "auth"
  | "rate_limited"
  | "not_found"
  | "upstream";
