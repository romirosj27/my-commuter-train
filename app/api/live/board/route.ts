import { getBoard } from "@/lib/live/rtt";
import { readRouteParams } from "@/lib/live/request";
import { respond } from "@/lib/live/respond";

export function GET(request: Request) {
  return respond(async () => getBoard(...readRouteParams(request)));
}
