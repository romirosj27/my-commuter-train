import { database } from "@/lib/mongo/database";
import type { AlertState } from "./decide";

interface StateDoc extends Partial<AlertState> {
  _id: string;
  updatedAt: Date;
}

export async function stateCollection() {
  return (await database()).collection<StateDoc>("alertState");
}
