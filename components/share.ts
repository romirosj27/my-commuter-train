import { best, hhmm, lateBy } from "@/lib/live/format";
import type { CallTime } from "@/lib/live/types";
import { stationName } from "@/lib/stations";

export const journeyPath = (id: string, from: string, to: string, shared = false) =>
  `/journey?${new URLSearchParams({ id, from, to, ...(shared && { shared: "1" }) })}`;

export function runningText(
  from: string,
  to: string,
  departure: CallTime | null,
  arrival: CallTime | null,
): string {
  const late = lateBy(arrival) ?? lateBy(departure);
  const due = best(arrival);
  return (
    `I'm on the ${hhmm(departure?.planned)} from ${stationName(from)}` +
    (due ? `, due into ${stationName(to)} at ${hhmm(due)}` : ` to ${stationName(to)}`) +
    (late && late > 0 ? ` (${late} min late).` : ".")
  );
}

/** Opens the phone's share menu, or copies where there isn't one. Returns what to tell the user. */
export async function share(text: string, path?: string): Promise<string> {
  const url = path && new URL(path, location.origin).href;
  if (navigator.share) {
    try {
      await navigator.share({ text, ...(url && { url }) });
    } catch (error) {
      if ((error as Error).name !== "AbortError") return "Couldn't open the share menu.";
    }
    return "";
  }
  try {
    await navigator.clipboard.writeText([text, url].filter(Boolean).join(" "));
    return "Copied. Paste it into a message.";
  } catch {
    return "Couldn't copy the message.";
  }
}
