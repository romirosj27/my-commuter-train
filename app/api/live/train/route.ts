import { getTrain } from "@/lib/live/rtt";
import { readTrainId } from "@/lib/live/request";
import { respond } from "@/lib/live/respond";

export function GET(request: Request) {
  return respond(async () => getTrain(readTrainId(request)));
}
