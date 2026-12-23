import type { MongoClient } from "mongodb";
import { addDays, isWeekday, londonDate } from "../live/clock";
import { type DayTrain, getDay } from "../live/rtt";
import type { UsualDay } from "../live/types";
import { summarise } from "./usual";

/** RTT's smaller plans keep 14 days of history. */
const LOOK_BACK = 13;
/** Days already saved here stay useful for longer. */
const REMEMBER = 90;

interface RouteDay {
  _id: string;
  trains: DayTrain[];
}

const loading = new Map<string, Promise<unknown>>();
const lastTry = new Map<string, number>();

/**
 * What normally happens on a route on weekdays. Past days never change, so each is fetched once
 * and kept in MongoDB. One missing day is added per call, to stay within RTT's request limits, so
 * a new route fills in over its first few visits.
 */
export async function getUsual(from: string, to: string): Promise<UsualDay> {
  if (!process.env.MONGODB_URI) return { days: 0, filling: false, trains: {} };
  const mongo = await import("../mongo");
  const client: MongoClient = await mongo.default;
  const days = client.db("data").collection<RouteDay>("routeDays");

  const today = londonDate(Date.now());
  const route = `${from}-${to}`;
  const idFor = (date: string) => `${route} ${date}`;
  const found = await days
    .find({ _id: { $gte: idFor(addDays(today, -REMEMBER)), $lt: idFor(today) } })
    .toArray();
  const missing = Array.from({ length: LOOK_BACK }, (_, i) => addDays(today, -1 - i)).filter(
    (date) => isWeekday(date) && !found.some((f) => f._id === idFor(date)),
  );

  let filling = missing.length > 0;
  const rested = Date.now() - (lastTry.get(route) ?? 0) > 55_000;
  if (filling && rested && !loading.has(route)) {
    lastTry.set(route, Date.now());
    const _id = idFor(missing[0]);
    const job = getDay(from, to, missing[0])
      .then(async (trains) => {
        await days.updateOne({ _id }, { $set: { trains } }, { upsert: true });
        found.push({ _id, trains });
        filling = missing.length > 1;
      })
      .catch((error) => console.error("Couldn't load a past day:", error))
      .finally(() => loading.delete(route));
    loading.set(route, job);
    await job;
  }
  const past = found.map((f) => ({ date: f._id.slice(-10), trains: f.trains }));
  return { days: past.length, filling, trains: summarise(past) };
}
