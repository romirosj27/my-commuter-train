import { requirePerson } from "@/lib/accounts/current";
import { type AlertPlan, readPlan } from "@/lib/alerts/plan";
import { loadPlan, savePlan } from "@/lib/alerts/settings";
import { respond } from "@/lib/live/respond";
import { LiveError } from "@/lib/live/rtt";

export function GET(request: Request) {
  return respond(async () => {
    return loadPlan((await requirePerson(request)).key);
  });
}

export function PUT(request: Request) {
  return respond(async () => {
    const { key } = await requirePerson(request);
    const body = await request.json().catch(() => null);
    let plan: AlertPlan;
    try {
      plan = readPlan(body);
    } catch (error) {
      throw new LiveError("bad_request", (error as Error).message);
    }
    await savePlan(key, plan);
    return plan;
  });
}
