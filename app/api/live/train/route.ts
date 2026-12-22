import { respond } from "@/lib/live/respond";
import { getTrain, LiveError } from "@/lib/live/rtt";

export function GET(request: Request) {
  return respond(async () => {
    const id = new URL(request.url).searchParams.get("id") ?? "";
    if (!/^[A-Za-z0-9]{1,12}:\d{4}-\d{2}-\d{2}$/.test(id)) {
      throw new LiveError("bad_request", "That train reference isn't valid.");
    }
    return getTrain(id);
  });
}
