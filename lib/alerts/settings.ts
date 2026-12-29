import { database } from "@/lib/mongo/database";
import { stations } from "@/lib/stations";
import { parseWatches } from "./decide";
import type { AlertPlan } from "./plan";

interface PlanDoc extends AlertPlan {
  _id: string;
}

const collection = async () => (await database()).collection<PlanDoc>("alertSettings");
/** The owner's was saved before there were accounts. */
const idFor = (key: string) => (key === "owner" ? "plan" : key);

/** What someone chose in the app. Until the owner has chosen, theirs comes from ALERT_TRAINS. */
export async function loadPlan(key: string): Promise<AlertPlan> {
  const saved = await (await collection()).findOne({ _id: idFor(key) });
  if (saved) return { trains: saved.trains, backOn: saved.backOn };
  if (key !== "owner") return { trains: [], backOn: null };
  const known = (code: string) => stations.some((s) => s.code === code);
  return { trains: parseWatches(process.env.ALERT_TRAINS ?? "", known), backOn: null };
}

export async function savePlan(key: string, { trains, backOn }: AlertPlan) {
  await (await collection()).updateOne({ _id: idFor(key) }, { $set: { trains, backOn } }, { upsert: true });
}

export const removePlan = async (key: string) => (await collection()).deleteOne({ _id: idFor(key) });
