import { type AlertPlan, readPlan } from "@/lib/alerts/plan";
import { requireOwner } from "@/lib/alerts/secret";
import { loadPlan, savePlan } from "@/lib/alerts/settings";
import { respond } from "@/lib/live/respond";
import { LiveError } from "@/lib/live/rtt";

export function GET(request: Request) {
  return respond(async () => {
    requireOwner(request);
    return loadPlan();
  });
}

export function PUT(request: Request) {
  return respond(async () => {
    requireOwner(request);
    const body = await request.json().catch(() => null);
    let plan: AlertPlan;
    try {
      plan = readPlan(body);
    } catch (error) {
      throw new LiveError("bad_request", (error as Error).message);
    }
    await savePlan(plan);
    return plan;
  });
}
