import { database } from "@/lib/mongo/database";
import { isOwnerEmail, sameMailbox } from "./emails";

interface Invite {
  /** The address in its `sameMailbox` form. */
  _id: string;
  email: string;
  addedAt: Date;
}

/** Everyone shares one limited allowance of train data. */
export const MOST_INVITES = 5;

export const invites = async () => (await database()).collection<Invite>("invites");

export const mayEnter = async (email: string) =>
  isOwnerEmail(email) || Boolean(await (await invites()).findOne({ _id: sameMailbox(email) }));
