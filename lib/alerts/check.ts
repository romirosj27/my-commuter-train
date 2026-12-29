import { peopleToAlert } from "@/lib/accounts/people";
import type { Person } from "@/lib/accounts/person";
import { checkSome } from "@/lib/delays/store";
import { getUsual } from "@/lib/history/store";
import { londonDate } from "@/lib/live/clock";
import { quickest } from "@/lib/live/planb";
import { getBoard, getIncoming, hasSpareRequests, LiveError, toInstant } from "@/lib/live/rtt";
import type { Train } from "@/lib/live/types";
import { stationName } from "@/lib/stations";
import { decide, NOTHING_SENT, type Watch, writeEmail } from "./decide";
import { eveningCheck } from "./evening";
import { notify } from "./notify";
import { type AlertPlan, isPaused, trainsOn } from "./plan";
import { loadPlan } from "./settings";
import { stateCollection, stateId } from "./state";

const MINUTE = 60_000;
/** Start looking this long before the timetabled departure, and stop this long after it. */
const LOOK_AHEAD = 90 * MINUTE;
const LOOK_BEHIND = 60 * MINUTE;
/** Restricted tokens only see 60 minutes ahead, so absence means nothing earlier than this. */
const MISSING_WITHIN = 45 * MINUTE;

/** Up to three catchable trains, the soonest to arrive first. */
function alternativesTo(train: Train | null, trains: Train[], now: number): Train[] {
  let left = trains.filter((t) => t !== train);
  const found: Train[] = [];
  while (found.length < 3) {
    const best = quickest(left, now);
    if (!best) break;
    found.push(best);
    left = left.filter((t) => t !== best);
  }
  return found;
}

async function checkOne(person: Person, watch: Watch, appUrl: string): Promise<string> {
  const now = Date.now();
  const day = londonDate(now);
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
  const _id = stateId(person.key, `${day} ${label}`);
  const before = { ...NOTHING_SENT, ...(await states.findOne({ _id })) };
  const names = { from: stationName(watch.from), to: stationName(watch.to) };
  // A bonus check: never let it hold up a real alert.
  const incoming =
    train && !train.cancelled && hasSpareRequests() ? await getIncoming(train.id).catch(() => null) : null;
  const { state, changes } = decide(train, before, names.to, incoming);

  let sent = "no change";
  if (changes.length) {
    const alternatives = alternativesTo(train, board.trains, now);
    sent = await notify(
      writeEmail(watch, names, changes, train, alternatives, appUrl),
      appUrl,
      person,
    );
  }
  // Saved only after the alert has gone, so a failed send is retried on the next check.
  const { missing, cancelled, skipsStop, late, platform, warned = false } = state;
  await states.updateOne(
    { _id },
    { $set: { missing, cancelled, skipsStop, late, platform, warned, updatedAt: new Date() } },
    { upsert: true },
  );
  return `${label}: ${sent}`;
}

const transient = (error: unknown) =>
  error instanceof LiveError && ["rate_limited", "upstream"].includes(error.code);

async function checkPerson(person: Person, plan: AlertPlan, appUrl: string, forceEvening: boolean) {
  const results: string[] = [];
  const attempt = async (label: string, job: () => Promise<string>) => {
    try {
      results.push(await job());
    } catch (error) {
      if (!transient(error)) throw error;
      results.push(`${label}: live feed unavailable`);
    }
  };

  if (!forceEvening) {
    if (isPaused(plan, Date.now())) results.push(`Paused until ${plan.backOn}`);
    for (const watch of trainsOn(plan, londonDate(Date.now()))) {
      await attempt(`${watch.from}-${watch.to} ${watch.time}`, () => checkOne(person, watch, appUrl));
    }
  }
  await attempt("Evening check", () => eveningCheck(person, plan, appUrl, forceEvening));
  return results;
}

/**
 * Checks everyone's chosen trains for today, and runs their evening checks. Throws only for problems
 * that need fixing: the feed being busy or briefly down fixes itself by the next check.
 */
export async function checkAlerts(appUrl: string, forceEvening = false): Promise<string[]> {
  const people = await Promise.all(
    (await peopleToAlert()).map(async (person) => ({ person, plan: await loadPlan(person.key) })),
  );
  const results: string[] = [];
  const problems: unknown[] = [];
  let others = 0;
  for (const { person, plan } of people) {
    if (!plan.trains.length) {
      if (person.owner) results.push("No trains chosen");
      continue;
    }
    try {
      const said = await checkPerson(person, plan, appUrl, forceEvening);
      // The caller's log may be public, so other people's trains stay out of it.
      if (person.owner) results.push(...said);
      else others++;
    } catch (error) {
      problems.push(error); // One person's problem shouldn't cost the others their alerts.
    }
  }
  if (others) results.push(`Other people checked: ${others}`);

  // A quiet minute's work towards usual platforms and delay odds. Never worth failing over.
  const trains = people.flatMap(({ plan }) => plan.trains);
  if (trains.length) {
    const { from, to } = trains[Math.floor(Date.now() / 60_000) % trains.length];
    await getUsual(from, to).catch((error) => console.error("History not updated:", error));
  }
  // Keeps today's worst delays up to date when nobody is looking at them.
  await checkSome(1, 90 * MINUTE).catch((error) => console.error("Delays not updated:", error));
  if (problems.length) throw new AggregateError(problems, "Some alerts couldn't be checked.");
  return results;
}
