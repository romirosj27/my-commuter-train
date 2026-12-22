import { best } from "@/lib/live/format";
import { getBoard, LiveError, toInstant } from "@/lib/live/rtt";
import { stationName, stations } from "@/lib/stations";
import { type AlertState, decide, NOTHING_SENT, parseWatches, type Watch, writeEmail } from "./decide";
import type { MongoClient } from "mongodb";
import { sendEmail } from "./email";

const MINUTE = 60_000;
/** Start looking this long before the timetabled departure, and stop this long after it. */
const LOOK_AHEAD = 90 * MINUTE;
const LOOK_BEHIND = 60 * MINUTE;
/** Restricted tokens only see 60 minutes ahead, so absence means nothing earlier than this. */
const MISSING_WITHIN = 45 * MINUTE;

const londonDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" });

interface StateDoc extends AlertState {
  _id: string;
  updatedAt: Date;
}

async function stateCollection() {
  // Imported on demand because connecting starts as soon as the module loads.
  const mongo = await import("@/lib/mongo");
  const client: MongoClient = await mongo.default;
  return client.db("data").collection<StateDoc>("alertState");
}

async function checkOne(watch: Watch, appUrl: string): Promise<string> {
  const now = Date.now();
  const day = londonDate.format(now);
  const planned = Date.parse(toInstant(`${day}T${watch.time}:00`)!);
  const label = `${watch.from}-${watch.to} ${watch.time}`;
  if (now < planned - LOOK_AHEAD || now > planned + LOOK_BEHIND) return `${label}: not due`;

  const board = await getBoard(watch.from, watch.to);
  if (board.stale) return `${label}: live feed unavailable`;

  const train =
    board.trains.find((t) => Date.parse(t.departure.planned ?? "") === planned) ?? null;
  if (train?.departure.happened) return `${label}: departed`;
  if (!train && (now > planned || now < planned - MISSING_WITHIN)) return `${label}: not listed`;

  const states = await stateCollection();
  const _id = `${day} ${label}`;
  const before = (await states.findOne({ _id })) ?? NOTHING_SENT;
  const names = { from: stationName(watch.from), to: stationName(watch.to) };
  const { state, changes } = decide(train, before, names.to);

  if (changes.length) {
    const alternatives = board.trains
      .filter(
        (t) =>
          t !== train &&
          !t.cancelled &&
          !t.arrivalCancelled &&
          !t.departure.happened &&
          Date.parse(best(t.departure) ?? "") > now,
      )
      .slice(0, 3);
    await sendEmail(writeEmail(watch, names, changes, train, alternatives, appUrl));
  }
  // Saved only after the email has gone, so a failed send is retried on the next check.
  const { missing, cancelled, skipsStop, late, platform } = state;
  await states.updateOne(
    { _id },
    { $set: { missing, cancelled, skipsStop, late, platform, updatedAt: new Date() } },
    { upsert: true },
  );
  return `${label}: ${changes.length ? "email sent" : "no change"}`;
}

/** Checks each watched train, Monday to Friday. Throws only for problems that need fixing. */
export async function checkAlerts(appUrl: string): Promise<string[]> {
  const watches = parseWatches(process.env.ALERT_TRAINS ?? "", (code) =>
    stations.some((s) => s.code === code),
  );
  if (!watches.length) throw new Error("ALERT_TRAINS is not set, so there is no train to watch.");

  const weekday = new Date(londonDate.format(Date.now())).getUTCDay();
  if (weekday === 0 || weekday === 6) return ["No checks at weekends"];

  const results: string[] = [];
  for (const watch of watches) {
    try {
      results.push(await checkOne(watch, appUrl));
    } catch (error) {
      // The feed being busy or briefly down fixes itself; the next check will try again.
      const passing =
        error instanceof LiveError && ["rate_limited", "upstream"].includes(error.code);
      if (!passing) throw error;
      results.push(`${watch.from}-${watch.to} ${watch.time}: live feed unavailable`);
    }
  }
  return results;
}
