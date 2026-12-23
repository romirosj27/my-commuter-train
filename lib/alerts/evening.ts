import { addDays, isWeekday, londonDate, londonTime } from "@/lib/live/clock";
import { getDay } from "@/lib/live/rtt";
import { stationName } from "@/lib/stations";
import type { Watch } from "./decide";
import { sendEmail } from "./email";
import { claimNote, tomorrowNote } from "./notes";
import { stateCollection } from "./state";

/** Late enough for today's trains to have arrived; the long window allows for missed checks. */
const FROM = "20:45";
const UNTIL = "23:30";

/** Once an evening: today's possible claims, and anything unusual about tomorrow's trains. */
export async function eveningCheck(watches: Watch[], appUrl: string, force: boolean) {
  const now = Date.now();
  const time = londonTime(now);
  if (!force && (time < FROM || time > UNTIL)) return "Evening check: not due";

  const today = londonDate(now);
  const tomorrow = addDays(today, 1);
  const states = await stateCollection();
  const _id = `${today} evening`;
  if (!force && (await states.findOne({ _id }))) return "Evening check: already done";

  const notes: string[] = [];
  for (const { from, to, time: leaves } of watches) {
    const title = `${leaves} ${stationName(from)} to ${stationName(to)}`;
    if (isWeekday(today)) {
      const train = (await getDay(from, to, today)).find((t) => t.time === leaves);
      const note = train && claimNote(train, title);
      if (note) notes.push(note);
    }
    if (isWeekday(tomorrow)) {
      const note = tomorrowNote(await getDay(from, to, tomorrow), leaves, title);
      if (note) notes.push(note);
    }
  }

  if (notes.length) {
    const about = notes.some((n) => n.startsWith("Tomorrow"))
      ? "Check tomorrow's train"
      : "You may be able to claim for today's train";
    await sendEmail({ subject: about, text: [...notes, `Live times: ${appUrl}`].join("\n\n") });
  }
  if (!force) await states.insertOne({ _id, updatedAt: new Date() });
  return `Evening check: ${notes.length ? "email sent" : "nothing to report"}`;
}
