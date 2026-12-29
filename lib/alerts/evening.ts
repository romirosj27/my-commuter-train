import type { Person } from "@/lib/accounts/person";
import { addDays, londonDate, londonTime } from "@/lib/live/clock";
import { getDay } from "@/lib/live/rtt";
import { stationName } from "@/lib/stations";
import { claimNote, tomorrowNote } from "./notes";
import { notify } from "./notify";
import { type AlertPlan, trainsOn } from "./plan";
import { stateCollection, stateId } from "./state";

/** Late enough for today's trains to have arrived; the long window allows for missed checks. */
const FROM = "20:45";
const UNTIL = "23:30";

/** Once an evening: today's possible claims, and anything unusual about tomorrow's trains. */
export async function eveningCheck(person: Person, plan: AlertPlan, appUrl: string, force: boolean) {
  const now = Date.now();
  const time = londonTime(now);
  if (!force && (time < FROM || time > UNTIL)) return "Evening check: not due";

  const today = londonDate(now);
  const tomorrow = addDays(today, 1);
  const states = await stateCollection();
  const _id = stateId(person.key, `${today} evening`);
  if (!force && (await states.findOne({ _id }))) return "Evening check: already done";

  const notes: string[] = [];
  for (const { from, to, time: leaves } of trainsOn(plan, today)) {
    const train = (await getDay(from, to, today)).find((t) => t.time === leaves);
    const note = train && claimNote(train, `${leaves} ${stationName(from)} to ${stationName(to)}`);
    if (note) notes.push(note);
  }
  for (const { from, to, time: leaves } of trainsOn(plan, tomorrow)) {
    const title = `${leaves} ${stationName(from)} to ${stationName(to)}`;
    const note = tomorrowNote(await getDay(from, to, tomorrow), leaves, title);
    if (note) notes.push(note);
  }

  let sent = "nothing to report";
  if (notes.length) {
    const about = notes.some((n) => n.startsWith("Tomorrow"))
      ? "Check tomorrow's train"
      : "You may be able to claim for today's train";
    const text = [...notes, `Live times: ${appUrl}`].join("\n\n");
    sent = await notify({ subject: about, text }, appUrl, person);
  }
  if (!force) await states.insertOne({ _id, updatedAt: new Date() });
  return `Evening check: ${sent}`;
}
