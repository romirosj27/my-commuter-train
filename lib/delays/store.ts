import { addDays } from "../live/clock";
import { getWorstAt, spareShare } from "../live/rtt";
import type { Delay, WorstDelays } from "../live/types";
import { database } from "../mongo/database";
import { WATCHED } from "./regions";
import { byRegion, railDay } from "./worst";

const MINUTE = 60_000;
/** Leaves most of each hour's requests for live times and alerts. */
const KEEP_BACK = 0.6;

interface CheckDoc {
  /** Day, then station. */
  _id: string;
  /** When someone last set about checking it, so two copies of the app don't both do it. */
  tried: number;
  at?: number;
  worst?: Delay | null;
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

/** Checks the stations left longest, if they were last checked over `after` ago. */
export async function checkSome(most: number, after: number) {
  const day = railDay(Date.now());
  const checks = await collection();
  const seen = new Map((await checks.find({ _id: { $regex: `^${day} ` } }).toArray()).map((d) => [d._id, d]));
  const due = WATCHED.map((code) => ({ code, _id: `${day} ${code}` }))
    .map((s) => ({ ...s, last: Math.max(seen.get(s._id)?.at ?? 0, seen.get(s._id)?.tried ?? 0) }))
    .filter((s) => Date.now() - s.last > after)
    .sort((a, b) => a.last - b.last)
    .slice(0, most);

  for (const { code, _id } of due) {
    if (spareShare() < KEEP_BACK) return;
    if (!(await claim(_id, 2 * MINUTE))) continue;
    const worst = await getWorstAt(code, day);
    await checks.updateOne({ _id }, { $set: { worst, at: Date.now() } });
  }
  if (due.length) await checks.deleteMany({ _id: { $lt: addDays(day, -7) } });
}

/** While someone is looking: a couple of stations every half minute, until all are recent. */
export async function checkForViewer() {
  if (await claim("viewer", 25_000)) await checkSome(2, 45 * MINUTE);
}

export async function getWorst(): Promise<WorstDelays> {
  const day = railDay(Date.now());
  const docs = await (await collection()).find({ _id: { $regex: `^${day} ` }, at: { $exists: true } }).toArray();
  return {
    day,
    checked: docs.length,
    stations: WATCHED.length,
    regions: byRegion(docs.map((d) => ({ code: d._id.slice(-3), at: d.at!, worst: d.worst ?? null }))),
  };
}
