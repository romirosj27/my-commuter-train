/**
 * Client for the Realtime Trains next-generation API.
 * Spec: https://realtimetrains.github.io/api-specification/
 *
 * Server only: RTT revokes tokens that are shipped inside a user-facing app.
 */
import { addDays, londonDate, londonTime } from "./clock.ts";
import { watchedName } from "../delays/regions.ts";
import { type SeenTrain, type StationDay, tally } from "../delays/tally.ts";
import { DAY_STARTS } from "../delays/worst.ts";
import { type Trip, traceStep } from "./detective.ts";
import { best, lateBy } from "./format.ts";
import { type Allowance, readAllowance, stretch } from "./pace.ts";
import type {
  Board, CallTime, Cause, Delay, Incoming, LiveErrorCode, Platform, Stop, Train, TrainDetail,
} from "./types";

// ---- The parts of the RTT response we use -------------------------------------------------

interface RttTime {
  scheduleInternal?: string | null;
  scheduleAdvertised?: string | null;
  realtimeForecast?: string | null;
  realtimeEstimate?: string | null;
  realtimeActual?: string | null;
  isCancelled?: boolean;
}

interface RttPlace {
  description?: string;
  shortCodes?: string[];
  longCodes?: string[];
}

interface RttCall {
  temporalData?: {
    arrival?: RttTime | null;
    departure?: RttTime | null;
    scheduledCallType?: string | null;
    realtimeCallType?: string | null;
    displayAs?: string | null;
    status?: string | null;
  };
  locationMetadata?: {
    platform?: { planned?: string | null; actual?: string | null } | null;
    numberOfVehicles?: number | null;
  } | null;
}

interface RttReason {
  type?: string;
  shortText?: string;
  longText?: string | null;
}

interface RttSchedule {
  identity: string;
  departureDate: string;
  operator?: { code?: string; name?: string };
  modeType?: string;
  inPassengerService?: boolean;
  trainReportingIdentity?: string;
}

export interface RttLineUpService extends RttCall {
  scheduleMetadata: RttSchedule;
  origin?: { location?: RttPlace }[];
  destination?: { location?: RttPlace }[];
  reasons?: RttReason[] | null;
}

export interface RttService {
  scheduleMetadata: RttSchedule;
  locations?: (RttCall & {
    location?: RttPlace;
    associatedServices?: {
      associationData?: { associationType?: string };
      scheduleMetadata?: RttSchedule;
    }[] | null;
  })[];
  reasons?: RttReason[] | null;
}

// ---- Mapping RTT data to the app's model --------------------------------------------------

const londonOffset = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/London",
  timeZoneName: "longOffset",
});

/** The spec allows times without an offset, which mean local time at the station. */
export function toInstant(value?: string | null): string | null {
  if (!value) return null;
  if (/(Z|[+-]\d\d:?\d\d)$/.test(value)) return new Date(value).toISOString();
  const asUtc = new Date(`${value}Z`);
  const summer = londonOffset.format(asUtc).includes("+01:00");
  return new Date(asUtc.getTime() - (summer ? 3_600_000 : 0)).toISOString();
}

function toTime(t?: RttTime | null): CallTime | null {
  if (!t) return null;
  const planned = toInstant(t.scheduleAdvertised ?? t.scheduleInternal);
  const live = toInstant(t.realtimeActual ?? t.realtimeForecast ?? t.realtimeEstimate);
  return planned || live ? { planned, live, happened: Boolean(t.realtimeActual) } : null;
}

function toPlatform(call?: RttCall): Platform | null {
  const { planned, actual } = call?.locationMetadata?.platform ?? {};
  const name = actual || planned;
  if (!name) return null;
  return {
    name,
    changed: Boolean(actual && planned && actual !== planned),
    confirmed: Boolean(actual),
  };
}

const isRemoved = (call: RttCall) =>
  ["CANCELLED", "DIVERTED"].includes(call.temporalData?.displayAs ?? "");

function toReason(reasons: RttReason[] | null | undefined, cancelled: boolean): string | null {
  const reason =
    reasons?.find((r) => r.type === (cancelled ? "CANCEL" : "DELAY")) ?? reasons?.[0];
  return reason?.longText || reason?.shortText || null;
}

const trainId = (s: RttSchedule) => `${s.identity}:${s.departureDate}`;

function operatorName(s: RttSchedule): string {
  const name = s.operator?.name ?? "Unknown operator";
  return s.modeType?.includes("BUS") ? `${name} replacement bus` : name;
}

function canBoard(s: RttLineUpService): boolean {
  if (s.scheduleMetadata.inPassengerService === false || !s.temporalData?.departure) return false;
  const call = s.temporalData.realtimeCallType ?? s.temporalData.scheduledCallType;
  return call !== "ADVERTISED_SET_DOWN" && call !== "OPERATIONAL_ONLY";
}

export function toTrains(departures: RttLineUpService[], arrivals: RttLineUpService[]): Train[] {
  const arrivalsById = new Map(arrivals.map((s) => [trainId(s.scheduleMetadata), s]));

  return departures
    .filter(canBoard)
    .flatMap((s): Train[] => {
      const meta = s.scheduleMetadata;
      const id = trainId(meta);
      const departure = toTime(s.temporalData?.departure);
      if (!departure) return [];
      const there = arrivalsById.get(id);
      const cancelled =
        isRemoved(s) ||
        Boolean(s.temporalData?.departure?.isCancelled) ||
        s.temporalData?.displayAs === "TERMINATES";

      return [{
        id,
        headcode: meta.trainReportingIdentity ?? null,
        operatorCode: meta.operator?.code ?? "",
        operatorName: operatorName(meta),
        terminus:
          s.destination?.map((d) => d.location?.description).filter(Boolean).join(" and ") ||
          "unknown destination",
        departure,
        arrival: toTime(there?.temporalData?.arrival),
        platform: toPlatform(s),
        cancelled,
        arrivalCancelled: Boolean(
          !cancelled &&
            there &&
            (isRemoved(there) ||
              there.temporalData?.arrival?.isCancelled ||
              there.temporalData?.displayAs === "STARTS"),
        ),
        reason: toReason(s.reasons, cancelled),
        atPlatform: ["AT_PLATFORM", "DEPART_PREPARING", "DEPART_READY"].includes(
          s.temporalData?.status ?? "",
        ),
        carriages: s.locationMetadata?.numberOfVehicles || null,
      }];
    })
    .sort((a, b) => leaves(a).localeCompare(leaves(b)));
}

const leaves = (t: Train) => t.departure.live ?? t.departure.planned ?? "";

export function toDetail(service: RttService): Omit<TrainDetail, "fetchedAt" | "stale"> {
  const meta = service.scheduleMetadata;
  const stops = (service.locations ?? [])
    .filter((l) => {
      // Passing points have no call type; advertised stops keep theirs even when cancelled.
      const call = l.temporalData?.scheduledCallType ?? l.temporalData?.realtimeCallType;
      return Boolean(call) && call !== "OPERATIONAL_ONLY";
    })
    .map((l): Stop => ({
      code: l.location?.shortCodes?.[0] ?? l.location?.longCodes?.[0] ?? "",
      name: l.location?.description ?? "Unknown stop",
      arrival: toTime(l.temporalData?.arrival),
      departure: toTime(l.temporalData?.departure),
      platform: toPlatform(l),
      cancelled: isRemoved(l),
    }));

  return {
    id: trainId(meta),
    operatorName: operatorName(meta),
    headcode: meta.trainReportingIdentity ?? null,
    reason: toReason(service.reasons, stops.length > 0 && stops.every((s) => s.cancelled)),
    stops,
  };
}

/** Shortest time allowed to turn a train round, unless the timetable itself allows less. */
const TURNROUND_MINUTES = 5;

export function incomingId(service: RttService): string | null {
  const before = service.locations?.[0]?.associatedServices?.find(
    (a) => a.associationData?.associationType === "FORM_FROM",
  );
  return before?.scheduleMetadata ? trainId(before.scheduleMetadata) : null;
}

/** Works out whether the train that forms this one will be back in time. */
export function toIncoming(own: RttService, before: RttService): Incoming | null {
  const start = toTime(own.locations?.[0]?.temporalData?.departure);
  const end = toTime(before.locations?.at(-1)?.temporalData?.arrival);
  const arrives = best(end);
  if (!start?.planned || start.happened || !end || !arrives) return null;

  const minutes = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / 60_000;
  const allowed = end.planned
    ? Math.min(TURNROUND_MINUTES, Math.max(0, minutes(end.planned, start.planned)))
    : TURNROUND_MINUTES;
  return {
    from: before.locations?.[0]?.location?.description ?? "its last trip",
    at: own.locations?.[0]?.location?.description ?? "its first station",
    late: lateBy(end),
    arrives,
    knockOn: Math.max(0, Math.round(minutes(start.planned, arrives) + allowed)),
  };
}

export interface DayTrain {
  /** Timetabled departure, UK time, HH:MM. */
  time: string;
  operatorCode: string;
  operatorName: string;
  /** Only the platform actually used. */
  platform: string | null;
  carriages: number | null;
  cancelled: boolean;
  /** Minutes late on arrival, or null if it hasn't arrived or wasn't recorded. */
  arrivedLate: number | null;
}

export const toDay = (trains: Train[]): DayTrain[] =>
  trains
    .filter((t) => t.departure.planned)
    .map((t) => ({
      time: londonTime(Date.parse(t.departure.planned!)),
      operatorCode: t.operatorCode,
      operatorName: t.operatorName,
      platform: t.platform?.confirmed ? t.platform.name : null,
      carriages: t.carriages,
      cancelled: t.cancelled || t.arrivalCancelled,
      arrivedLate: t.arrival?.happened ? lateBy(t.arrival) : null,
    }))
    .sort((a, b) => a.time.localeCompare(b.time));

/** Longer than this is more likely a mistake in the data than a delay. */
const BELIEVABLE_MINUTES = 12 * 60;

const placeNames = (places?: { location?: RttPlace }[]) =>
  places?.map((p) => p.location?.description).filter(Boolean).join(" and ") || null;

/** Leaves out empty trains, freight, buses, and trains only passing through. */
function isForPassengers({ scheduleMetadata: meta, temporalData }: RttLineUpService): boolean {
  const call = temporalData?.scheduledCallType ?? temporalData?.realtimeCallType;
  return (
    meta.inPassengerService === true &&
    (meta.modeType ?? "TRAIN") === "TRAIN" &&
    Boolean(call?.startsWith("ADVERTISED"))
  );
}

const SIDES = ["arrival", "departure"] as const;

function isCancelledHere(s: RttLineUpService): boolean {
  const sides = SIDES.map((side) => s.temporalData?.[side]).filter(Boolean);
  return isRemoved(s) || (sides.length > 0 && sides.every((side) => side!.isCancelled));
}

/** How late a train was, or is about to be, at a station. Null if it wasn't. */
function delayOf(s: RttLineUpService, at: string, now: number): Delay | null {
  const meta = s.scheduleMetadata;
  let worst: Delay | null = null;
  for (const side of SIDES) {
    const raw = s.temporalData?.[side];
    const time = toTime(raw);
    const late = lateBy(time);
    if (raw?.isCancelled || !time?.planned || !time.live || late === null) continue;
    // Forecasts count only once a train is overdue: before that they may well be made up.
    const overdue = Date.parse(time.planned) < now && Date.parse(time.live) > now - 5 * 60_000;
    if (!time.happened && !overdue) continue;
    if (late <= (worst?.late ?? 0) || late > BELIEVABLE_MINUTES) continue;
    worst = {
      id: trainId(meta),
      operatorName: operatorName(meta),
      from: placeNames(s.origin),
      to: placeNames(s.destination) ?? "unknown destination",
      at,
      late,
      planned: time.planned,
      live: time.live,
      stage: !time.happened ? "expected" : side === "arrival" ? "arrived" : "left",
      reason: toReason(s.reasons, false),
    };
  }
  return worst;
}

/** A station's day so far: its worst delay, and how each hour went. */
export function stationDay(services: RttLineUpService[], at: string, now: number): StationDay {
  let worst: Delay | null = null;
  const seen: SeenTrain[] = [];
  for (const s of services) {
    if (!isForPassengers(s)) continue;
    const planned = toTime(s.temporalData?.departure)?.planned ?? toTime(s.temporalData?.arrival)?.planned;
    const cancelled = isCancelledHere(s);
    const delay = cancelled ? null : delayOf(s, at, now);
    if (delay && delay.late > (worst?.late ?? 0)) worst = delay;
    if (!planned || Date.parse(planned) > now) continue;
    seen.push({
      id: trainId(s.scheduleMetadata),
      operatorName: operatorName(s.scheduleMetadata),
      from: placeNames(s.origin),
      to: placeNames(s.destination) ?? "unknown destination",
      planned,
      late: cancelled ? null : (delay?.late ?? 0),
      reason: toReason(s.reasons, cancelled),
    });
  }
  return { worst, ...tally(seen, now) };
}

// ---- Talking to RTT -----------------------------------------------------------------------

export class LiveError extends Error {
  code: LiveErrorCode;
  httpStatus?: number;
  constructor(code: LiveErrorCode, message: string, httpStatus?: number) {
    super(message);
    this.code = code;
    this.httpStatus = httpStatus;
  }
}

const BASE_URL = process.env.RTT_BASE_URL || "https://data.rtt.io";

let access: { token: string; expires: number } | null = null;
let blockedUntil = 0;
let allowance: Allowance = { hourLeft: null, dayLeft: null, share: 1 };

/** Enough left to spend on extras, such as past days. */
export const hasSpareRequests = () => spareShare() >= 0.5;

/** Share of the allowance left, or 0 while RTT is refusing requests. */
export const spareShare = () => (Date.now() < blockedUntil ? 0 : allowance.share);

function limitReached(): LiveError {
  const long = blockedUntil - Date.now() > 2 * 60_000;
  return new LiveError(
    "rate_limited",
    long
      ? `The app has used its live data allowance. Live times return at ${londonTime(blockedUntil + 60_000)}.`
      : "Too many live requests. Trying again shortly.",
    429,
  );
}

async function send(path: string, token: string): Promise<Response> {
  if (Date.now() < blockedUntil) {
    throw limitReached();
  }
  let res: Response;
  try {
    res = await fetch(BASE_URL + path, {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new LiveError("upstream", "Realtime Trains isn't answering.");
  }
  if (path !== "/api/get_access_token") allowance = readAllowance(res.headers);
  if (res.status === 429) {
    blockedUntil = Date.now() + (Number(res.headers.get("retry-after")) || 60) * 1000;
    throw limitReached();
  }
  if (res.status >= 500) {
    throw new LiveError("upstream", "Realtime Trains is having problems.", res.status);
  }
  return res;
}

/** RTT issues either a refresh token, swapped here for a short-lived one, or a long-life access token. */
async function accessToken(): Promise<string> {
  const configured = process.env.RTT_TOKEN;
  if (!configured) {
    throw new LiveError(
      "not_configured",
      "Live data isn't connected yet. Add your Realtime Trains token as RTT_TOKEN.",
    );
  }
  if (access && Date.now() < access.expires) return access.token;

  const res = await send("/api/get_access_token", configured);
  if (res.ok) {
    const body = await res.json();
    access = { token: body.token, expires: Date.parse(body.validUntil) - 60_000 };
  } else {
    access = { token: configured, expires: Date.now() + 3_600_000 };
  }
  return access.token;
}

/** Returns null for 204, RTT's "valid query, nothing found". */
async function get<T>(path: string, params: Record<string, string>): Promise<T | null> {
  const url = `${path}?${new URLSearchParams(params)}`;
  const res = await send(url, await accessToken());
  if (res.status === 204) return null;
  if (res.ok) return res.json();
  if (res.status === 401 || res.status === 403) {
    access = null;
    throw new LiveError("auth", "Realtime Trains rejected the token. Check RTT_TOKEN.", res.status);
  }
  if (res.status === 404) {
    throw new LiveError("not_found", "Realtime Trains has no details for this train.", 404);
  }
  throw new LiveError("upstream", "Realtime Trains couldn't answer that request.", res.status);
}

const HOUR = 3_600_000;
let wideWindowAllowed = true;
let detailedRefusedUntil = 0;

const isRefusal = (error: unknown) =>
  error instanceof LiveError && [400, 401, 403].includes(error.httpStatus ?? 0);

async function lineUp(params: Record<string, string>): Promise<RttLineUpService[]> {
  const body = await get<{ services?: RttLineUpService[] }>("/gb-nr/location", params);
  return body?.services ?? [];
}

/**
 * Looks from an hour ago (so badly delayed trains still show) to `hoursAhead` from now. Tokens may
 * be limited to RTT's default 60 minute window; then we ask for that, once per `fallbackStarts`.
 */
async function lineUpAround(
  params: Record<string, string>,
  hoursAhead: number,
  fallbackStarts: number[],
): Promise<RttLineUpService[]> {
  if (wideWindowAllowed) {
    try {
      return await lineUp({
        ...params,
        timeFrom: new Date(Date.now() - HOUR).toISOString(),
        timeWindow: String((hoursAhead + 1) * 60),
      });
    } catch (error) {
      if (!isRefusal(error)) throw error;
    }
  }
  const parts = await Promise.all(
    fallbackStarts.map((h) =>
      lineUp(h ? { ...params, timeFrom: new Date(Date.now() + h * HOUR).toISOString() } : params),
    ),
  );
  wideWindowAllowed = false; // The plain query worked, so it was the window that was refused.
  return parts.flat();
}

// ---- Caching ------------------------------------------------------------------------------
// The allowance is shared by everyone using the app, so answers are reused briefly, for longer
// as it runs down, and the last good one is served, marked stale, when RTT fails.

interface Entry { value: unknown; at: number }
const MAX_STALE = HOUR / 2;
const cache = new Map<string, Entry>();
const inFlight = new Map<string, Promise<unknown>>();

async function cached<T>(key: string, ttl: number, load: () => Promise<T>) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttl * stretch(allowance)) return { value: hit.value as T, at: hit.at, stale: false };

  let pending = inFlight.get(key) as Promise<T> | undefined;
  if (!pending) {
    pending = load().finally(() => inFlight.delete(key));
    inFlight.set(key, pending);
  }
  try {
    const value = await pending;
    const at = Date.now();
    for (const [k, entry] of cache) if (at - entry.at > MAX_STALE) cache.delete(k);
    cache.set(key, { value, at });
    return { value, at, stale: false };
  } catch (error) {
    if (hit && Date.now() - hit.at < MAX_STALE) {
      return { value: hit.value as T, at: hit.at, stale: true };
    }
    throw error;
  }
}

export async function getBoard(from: string, to: string): Promise<Board> {
  // Two queries cover every train: who leaves `from` for `to`, and when they reach `to`.
  const departures = await cached(`dep:${from}:${to}`, 55_000, () =>
    lineUpAround({ code: from, filterTo: to }, 3, [0]),
  );
  const arrivals = await cached(`arr:${from}:${to}`, 170_000, () =>
    lineUpAround({ code: to, filterFrom: from }, 9, [0, 1]),
  ).catch(() => null); // Departures are still worth showing on their own.

  return {
    fetchedAt: new Date(departures.at).toISOString(),
    stale: departures.stale,
    trains: toTrains(departures.value, arrivals?.value ?? []),
  };
}

/** Detailed mode adds the links between trains. It needs a paid plan, so fall back without it. */
async function fetchService(id: string): Promise<RttService> {
  const [identity, departureDate] = id.split(":");
  const load = (extra: Record<string, string>) =>
    get<{ service?: RttService }>("/gb-nr/service", { identity, departureDate, ...extra });

  let body: { service?: RttService } | null;
  if (Date.now() < detailedRefusedUntil) {
    body = await load({});
  } else {
    try {
      body = await load({ detailed: "true" });
    } catch (error) {
      if (!isRefusal(error)) throw error;
      body = await load({});
      detailedRefusedUntil = Date.now() + HOUR;
    }
  }
  if (!body?.service) {
    throw new LiveError("not_found", "Realtime Trains has no details for this train.");
  }
  return body.service;
}

const service = (id: string, ttl = 55_000) =>
  cached(`train:${id}`, ttl, () => fetchService(id));

export async function getTrain(id: string): Promise<TrainDetail> {
  const { value, at, stale } = await service(id);
  return { ...toDetail(value), fetchedAt: new Date(at).toISOString(), stale };
}

/** Null when the train has already set off or RTT doesn't link it to an earlier one. */
export async function getIncoming(id: string): Promise<Incoming | null> {
  const own = await service(id, 280_000);
  const before = incomingId(own.value);
  if (!before || own.value.locations?.[0]?.temporalData?.departure?.realtimeActual) return null;
  return toIncoming(own.value, (await service(before, 280_000)).value);
}

/** Follows a delay back from train to train. Stops at the first train that lost the time itself. */
export async function getCauses(id: string): Promise<Cause[]> {
  const MOST_TRAINS = 4; // Each costs a request.
  const causes: Cause[] = [];
  let next: string | null = id;
  while (next && causes.length < MOST_TRAINS) {
    let raw: RttService;
    try {
      raw = (await service(next, causes.length ? 5 * 60_000 : 55_000)).value;
    } catch (error) {
      if (!causes.length) throw error;
      break; // Show the part of the story we have.
    }
    const trip: Trip = toDetail(raw);
    const before = incomingId(raw);
    const step = traceStep(trip, Boolean(before));
    if (!step) break;
    causes.push(step);
    next = step.inherited ? before : null;
  }
  return causes;
}

/** Every remaining train until the small hours, for finding the last one. */
export async function getRestOfDay(from: string, to: string): Promise<{ trains: Train[] }> {
  const { value } = await cached(`rest:${from}:${to}`, 5 * 60_000, () => {
    const now = Date.now();
    const today = londonDate(now);
    const early = londonTime(now) < "03:30";
    const end = Date.parse(toInstant(`${early ? today : addDays(today, 1)}T03:30:00`)!);
    const minutes = Math.min(1439, Math.max(1, Math.round((end - now) / 60_000)));
    return lineUp({
      code: from,
      filterTo: to,
      timeFrom: new Date(now).toISOString(),
      timeWindow: String(minutes),
    });
  });
  return { trains: toTrains(value, []) };
}

/** One whole day on a route: past days show what happened, future ones what is planned. */
export async function getDay(from: string, to: string, date: string): Promise<DayTrain[]> {
  const { value } = await cached(`day:${from}:${to}:${date}`, 10 * 60_000, async () => {
    const day = { timeFrom: toInstant(`${date}T00:00:00`)!, timeWindow: "1439" };
    const departures = await lineUp({ code: from, filterTo: to, ...day });
    const arrivals = await lineUp({ code: to, filterFrom: from, ...day });
    return toDay(toTrains(departures, arrivals));
  });
  return value;
}

/** How a day has gone so far at a station. One request, however many trains there were. */
export async function getStationDay(code: string, day: string): Promise<StationDay> {
  const now = Date.now();
  const start = Date.parse(toInstant(`${day}T${DAY_STARTS}:00`)!);
  const minutes = Math.min(1439, Math.max(1, Math.ceil((now - start) / 60_000)));
  const services = await lineUp({
    code, timeFrom: new Date(start).toISOString(), timeWindow: String(minutes),
  });
  return stationDay(services, watchedName(code), now);
}

export async function getStatus() {
  const { value } = await cached("status", 10 * 60_000, () =>
    get<{ credentials?: { entitlements?: string[]; historyRestrictToDays?: number } }>(
      "/api/info",
      {},
    ),
  );
  const has = (name: string) =>
    (value?.credentials?.entitlements ?? []).some((e) => e.startsWith(name));
  return {
    connected: true,
    earlyWarnings: has("allowDetailed"),
    carriages: has("allowAllocations"),
    historyDays: value?.credentials?.historyRestrictToDays ?? null,
    requestsLeft: { hour: allowance.hourLeft, day: allowance.dayLeft },
  };
}
