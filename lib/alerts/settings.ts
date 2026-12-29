import { database } from "@/lib/mongo/database";
import { stations } from "@/lib/stations";
import { parseWatches } from "./decide";
import type { AlertPlan } from "./plan";

interface PlanDoc extends AlertPlan {
  _id: "plan";
}

const collection = async () => (await database()).collection<PlanDoc>("alertSettings");

/** What was chosen in the app, or ALERT_TRAINS until something has been. */
export async function loadPlan(): Promise<AlertPlan> {
  const saved = await (await collection()).findOne({ _id: "plan" });
  if (saved) return { trains: saved.trains, backOn: saved.backOn };
  const known = (code: string) => stations.some((s) => s.code === code);
  return { trains: parseWatches(process.env.ALERT_TRAINS ?? "", known), backOn: null };
}

export async function savePlan({ trains, backOn }: AlertPlan) {
  await (await collection()).updateOne({ _id: "plan" }, { $set: { trains, backOn } }, { upsert: true });
}
