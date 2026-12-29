import { database } from "@/lib/mongo/database";
import type { AlertState } from "./decide";

interface StateDoc extends Partial<AlertState> {
  _id: string;
  updatedAt: Date;
}

/** The owner's come without a name, as they did before there were accounts. */
export const stateId = (person: string, what: string) => (person === "owner" ? what : `${person} ${what}`);

export async function stateCollection() {
  return (await database()).collection<StateDoc>("alertState");
}
