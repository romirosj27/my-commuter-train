import type { MongoClient } from "mongodb";
import type { AlertState } from "./decide";

interface StateDoc extends Partial<AlertState> {
  _id: string;
  updatedAt: Date;
}

export async function stateCollection() {
  // Imported on demand because connecting starts as soon as the module loads.
  const mongo = await import("@/lib/mongo");
  const client: MongoClient = await mongo.default;
  return client.db("data").collection<StateDoc>("alertState");
}
