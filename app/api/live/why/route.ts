import { readTrainId } from "@/lib/live/request";
import { respond } from "@/lib/live/respond";
import { getCauses } from "@/lib/live/rtt";

export function GET(request: Request) {
  return respond(async () => ({ causes: await getCauses(readTrainId(request)) }));
}
