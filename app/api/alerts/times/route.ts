import { requirePerson } from "@/lib/accounts/current";
import { addDays, londonDate, weekdayOf } from "@/lib/live/clock";
import { readRouteParams } from "@/lib/live/request";
import { respond } from "@/lib/live/respond";
import { getDay } from "@/lib/live/rtt";

/** Timetabled trains on the next such weekday, so the user can pick one instead of typing. */
export function GET(request: Request) {
  return respond(async () => {
    await requirePerson(request);
    const [from, to] = readRouteParams(request);
    const day = Number(new URL(request.url).searchParams.get("day"));
    const tomorrow = addDays(londonDate(Date.now()), 1);
    const week = Array.from({ length: 7 }, (_, i) => addDays(tomorrow, i));
    const date = week.find((d) => weekdayOf(d) === day) ?? tomorrow;
    const trains = await getDay(from, to, date);
    return { date, trains: trains.map(({ time, operatorCode, operatorName }) => ({ time, operatorCode, operatorName })) };
  });
}
