import { respond } from "@/lib/live/respond";
import { getStatus } from "@/lib/live/rtt";

export const dynamic = "force-dynamic";

/** Open this in a browser to see whether the token works and what the plan unlocks. */
export function GET() {
  return respond(getStatus);
}
