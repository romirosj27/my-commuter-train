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
  /** Trips by weekday, 1 (Monday) to 5. */
  reliability: Record<number, Tally>;
}

/** How often something ran badly: cancelled, or 10 or more minutes late on arrival. */
export interface Tally {
  runs: number;
  bad: number;
}

export interface UsualDay {
  days: number;
  /** More past days are still being collected. */
  filling: boolean;
  trains: Record<string, Usual>;
}

/** One link in the chain of trains behind a delay, the user's own train first. */
export interface Cause {
  /** HH:MM and place it set off from. */
  time: string;
  from: string;
  /** What went wrong on this train. */
  lost: { minutes: number; where: string } | null;
  /** It started late because the train before it (the next link) arrived late. */
  inherited: number | null;
  reason: string | null;
}

export type LiveErrorCode =
  | "not_configured"
  | "database"
  | "signed_out"
  | "not_allowed"
  | "bad_request"
  | "auth"
  | "rate_limited"
  | "not_found"
  | "upstream";

/** One train's delay, as seen at one station. */
export interface Delay {
  id: string;
  operatorName: string;
  from: string | null;
  to: string;
  /** The station where it was seen. */
  at: string;
  late: number;
  planned: string;
  live: string;
  stage: "arrived" | "left" | "expected";
  reason: string | null;
}

export interface RegionDelay {
  region: string;
  worst: Delay | null;
  /** Null until all of its stations have been checked today. */
  checkedAt: string | null;
}

export interface WorstDelays {
  day: string;
  checked: number;
  stations: number;
  /** Worst first. */
  regions: RegionDelay[];
}

/** How an hour went at a station. Hours after midnight carry on from 24. */
export interface HourCount {
  hour: number;
  trains: number;
  /** 5 minutes or more. */
  late: number;
  cancelled: number;
}

export type Level = "good" | "some" | "bad" | "none";

export interface StationOnMap {
  code: string;
  name: string;
  checkedAt: string | null;
  hours: HourCount[];
  /** The hour before the last check. */
  latest: HourCount | null;
}

export interface DisruptionMap {
  day: string;
  checked: number;
  stations: StationOnMap[];
}

export interface StationDetail extends StationOnMap {
  /** The most common reason today. */
  cause: string | null;
  trains: {
    id: string;
    operatorName: string;
    from: string | null;
    to: string;
    planned: string;
    /** Null if it was cancelled. */
    late: number | null;
    reason: string | null;
  }[];
}
