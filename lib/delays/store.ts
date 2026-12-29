import { addDays } from "../live/clock";
import { getStationDay, LiveError, spareShare } from "../live/rtt";
import type { DisruptionMap, StationDetail, StationOnMap, WorstDelays } from "../live/types";
import { database } from "../mongo/database";
import { isWatched, WATCHED, watchedName } from "./regions";
import type { StationDay } from "./tally";
import { byRegion, railDay } from "./worst";

const MINUTE = 60_000;
/** Leaves most of each hour's requests for live times and alerts. */
const KEEP_BACK = 0.6;

interface CheckDoc extends Partial<StationDay> {
  /** Day, then station. */
  _id: string;
  /** When someone last set about checking it, so two copies of the app don't both do it. */
  tried: number;
  at?: number;
}

const collection = async () => (await database()).collection<CheckDoc>("delayChecks");

/** True for only one caller within `wait`. */
async function claim(_id: string, wait: number): Promise<boolean> {
  const now = Date.now();
  try {
    await (await collection()).updateOne(
      { _id, tried: { $lt: now - wait } },
      { $set: { tried: now } },
      { upsert: true },
    );
    return true;
  } catch (error) {
    if ((error as { code?: number }).code === 11000) return false; // It's there, and too recent.
    throw error;
  }
}

/** Checks one station, unless requests are short or someone else is on it. */
async function check(code: string, day: string) {
  const _id = `${day} ${code}`;
  if (spareShare() < KEEP_BACK || !(await claim(_id, 2 * MINUTE))) return;
  const found = await getStationDay(code, day);
  await (await collection()).updateOne({ _id }, { $set: { ...found, at: Date.now() } });
}

/** Today's checks, without each station's list of trains. */
const today = async (day: string) =>
  (await collection()).find({ _id: { $regex: `^${day} ` } }, { projection: { trains: 0 } }).toArray();

/** Checks the stations left longest, if they were last checked over `after` ago. */
export async function checkSome(most: number, after: number) {
  const day = railDay(Date.now());
  const seen = new Map((await today(day)).map((d) => [d._id.slice(-3), d]));
  const due = WATCHED.map((code) => {
    const doc = seen.get(code);
    // Checks saved before the map existed have no hours, so they need doing again.
    const old = doc?.at && !doc.hours;
    return { code, last: old ? 0 : Math.max(doc?.at ?? 0, doc?.tried ?? 0) };
  })
    .filter((s) => Date.now() - s.last > after)
    .sort((a, b) => a.last - b.last)
    .slice(0, most);

  for (const { code } of due) await check(code, day);
  if (due.length) await (await collection()).deleteMany({ _id: { $lt: addDays(day, -7) } });
}

/** While someone is looking: a couple of stations every half minute, until all are recent. */
export async function checkForViewer() {
  if (await claim("viewer", 25_000)) await checkSome(2, 45 * MINUTE);
}

export async function getWorst(): Promise<WorstDelays> {
  const day = railDay(Date.now());
  const docs = (await today(day)).filter((d) => d.at);
  return {
    day,
    checked: docs.length,
    stations: WATCHED.length,
    regions: byRegion(docs.map((d) => ({ code: d._id.slice(-3), at: d.at!, worst: d.worst ?? null }))),
  };
}

const onMap = (code: string, doc?: CheckDoc | null): StationOnMap => ({
  code,
  name: watchedName(code),
  checkedAt: doc?.at && doc.hours ? new Date(doc.at).toISOString() : null,
  hours: doc?.hours ?? [],
  latest: doc?.latest ?? null,
});

export async function getMap(): Promise<DisruptionMap> {
  const day = railDay(Date.now());
  const docs = new Map((await today(day)).map((d) => [d._id.slice(-3), d]));
  const stations = WATCHED.map((code) => onMap(code, docs.get(code)));
  return { day, checked: stations.filter((s) => s.checkedAt).length, stations };
}

/** One station in full. Looking at it brings it up to date. */
export async function getStation(code: string): Promise<StationDetail> {
  if (!isWatched(code)) throw new LiveError("bad_request", "That station isn't on the map.");
  const day = railDay(Date.now());
  const find = async () => (await collection()).findOne({ _id: `${day} ${code}` });
  let doc = await find();
  if (!doc?.hours || Date.now() - (doc.at ?? 0) > 5 * MINUTE) {
    // What's saved is still worth showing if this fails.
    await check(code, day).catch((error) => console.error("Station not updated:", error));
    doc = await find();
  }
  return { ...onMap(code, doc), cause: doc?.cause ?? null, trains: doc?.trains ?? [] };
}
