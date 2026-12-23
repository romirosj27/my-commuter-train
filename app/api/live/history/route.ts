import { getUsual } from "@/lib/history/store";
import { readRouteParams } from "@/lib/live/request";
import { respond } from "@/lib/live/respond";

export function GET(request: Request) {
  return respond(async () => getUsual(...readRouteParams(request)));
}
