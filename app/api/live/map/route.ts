import { after } from "next/server";
import { checkForViewer, getMap, getStation } from "@/lib/delays/store";
import { respond } from "@/lib/live/respond";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** Every station, or `?station=LDS` for one in full. */
export function GET(request: Request) {
  const code = new URL(request.url).searchParams.get("station");
  return respond(async () => {
    if (code !== null) return getStation(code);
    const found = await getMap();
    after(() => checkForViewer().catch((error) => console.error("Delays not updated:", error)));
    return found;
  });
}
