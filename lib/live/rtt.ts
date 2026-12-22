/**
 * Client for the Realtime Trains next-generation API.
 * Spec: https://realtimetrains.github.io/api-specification/
 *
 * Server only: RTT revokes tokens that are shipped inside a user-facing app.
 */
import type {
  Board, CallTime, LiveErrorCode, Platform, Stop, Train, TrainDetail,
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
  destination?: { location?: RttPlace }[];
  reasons?: RttReason[] | null;
}

export interface RttService {
  scheduleMetadata: RttSchedule;
  locations?: (RttCall & { location?: RttPlace })[];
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
  return name ? { name, changed: Boolean(actual && planned && actual !== planned) } : null;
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

async function send(path: string, token: string): Promise<Response> {
  if (Date.now() < blockedUntil) {
    throw new LiveError("rate_limited", "Too many live requests. Trying again shortly.");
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
  if (res.status === 429) {
    blockedUntil = Date.now() + (Number(res.headers.get("retry-after")) || 60) * 1000;
    throw new LiveError("rate_limited", "Too many live requests. Trying again shortly.", 429);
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
      const refused =
        error instanceof LiveError && [400, 401, 403].includes(error.httpStatus ?? 0);
      if (!refused) throw error;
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
// The free tier allows 10 requests a minute, shared by everyone using the app, so answers are
// reused briefly and the last good one is served, marked stale, when RTT fails.

interface Entry { value: unknown; at: number }
const MAX_STALE = HOUR / 2;
const cache = new Map<string, Entry>();
const inFlight = new Map<string, Promise<unknown>>();

async function cached<T>(key: string, ttl: number, load: () => Promise<T>) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttl) return { value: hit.value as T, at: hit.at, stale: false };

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

export async function getTrain(id: string): Promise<TrainDetail> {
  const [identity, departureDate] = id.split(":");
  const { value, at, stale } = await cached(`train:${id}`, 55_000, async () => {
    const body = await get<{ service?: RttService }>("/gb-nr/service", { identity, departureDate });
    if (!body?.service) {
      throw new LiveError("not_found", "Realtime Trains has no details for this train.");
    }
    return toDetail(body.service);
  });
  return { ...value, fetchedAt: new Date(at).toISOString(), stale };
}
