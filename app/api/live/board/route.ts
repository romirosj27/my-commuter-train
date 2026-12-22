import { respond } from "@/lib/live/respond";
import { getBoard, LiveError } from "@/lib/live/rtt";
import { stations } from "@/lib/stations";

export function GET(request: Request) {
  return respond(async () => {
    const params = new URL(request.url).searchParams;
    const from = params.get("from");
    const to = params.get("to");
    const known = (code: string | null) => stations.some((s) => s.code === code);
    if (!from || !to || from === to || !known(from) || !known(to)) {
      throw new LiveError("bad_request", "Choose two different stations from the list.");
    }
    return getBoard(from, to);
  });
}
