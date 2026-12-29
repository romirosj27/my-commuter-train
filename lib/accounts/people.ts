import type { ObjectId } from "mongodb";
import { stateCollection } from "@/lib/alerts/state";
import { removePlan } from "@/lib/alerts/settings";
import { removeBackup } from "@/lib/backupStore";
import { LiveError } from "@/lib/live/rtt";
import { database } from "@/lib/mongo/database";
import { removePhonesOf } from "@/lib/push/phones";
import { getAuth } from "./auth";
import { isOwnerEmail, looksLikeEmail, sameMailbox } from "./emails";
import { invites, MOST_INVITES } from "./invites";
import { OWNER, type Person } from "./person";

interface UserDoc {
  _id: ObjectId;
  email: string;
  name: string;
}

const users = async () => (await database()).collection<UserDoc>("user").find().toArray();

/**
 * Everyone who should get alerts. The owner always comes first, signed in or not, so alerts set up
 * before there were accounts carry on.
 */
export async function peopleToAlert(): Promise<Person[]> {
  const [everyone, invited] = await Promise.all([users(), (await invites()).find().toArray()]);
  const allowed = new Set(invited.map((i) => i._id));
  return [
    OWNER,
    ...everyone
      .filter((u) => !isOwnerEmail(u.email) && allowed.has(sameMailbox(u.email)))
      .map((u) => ({ key: String(u._id), email: u.email, owner: false })),
  ];
}

export async function listInvites() {
  const [everyone, invited] = await Promise.all([
    users(),
    (await invites()).find().sort({ addedAt: 1 }).toArray(),
  ]);
  const joined = new Set(everyone.map((u) => sameMailbox(u.email)));
  return { most: MOST_INVITES, people: invited.map((i) => ({ email: i.email, joined: joined.has(i._id) })) };
}

export async function invite(email: unknown) {
  if (!looksLikeEmail(email)) throw new LiveError("bad_request", "That isn't an email address.");
  if (isOwnerEmail(email)) throw new LiveError("bad_request", "That's you. You can always sign in.");
  const list = await invites();
  const _id = sameMailbox(email);
  if (await list.findOne({ _id })) throw new LiveError("bad_request", "They're already invited.");
  if ((await list.countDocuments()) >= MOST_INVITES) {
    throw new LiveError("bad_request", `You can invite up to ${MOST_INVITES} people.`);
  }
  await list.updateOne(
    { _id },
    { $setOnInsert: { email: email.trim(), addedAt: new Date() } },
    { upsert: true },
  );
}

/** Deletes everything kept about someone. Never the owner, whose data came before accounts. */
async function erase(key: string) {
  const { internalAdapter } = await (await getAuth()).$context;
  await internalAdapter.deleteUserSessions(key); // First, so nothing more can be saved.
  await Promise.all([removePhonesOf(key), removePlan(key), removeBackup(key)]);
  await (await stateCollection()).deleteMany({ _id: { $regex: `^${key} ` } });
  await internalAdapter.deleteUser(key);
}

/** Takes someone off the list, and deletes their account if they'd joined. */
export async function uninvite(email: unknown) {
  if (!looksLikeEmail(email) || isOwnerEmail(email)) throw new LiveError("bad_request", "They aren't on the list.");
  const _id = sameMailbox(email);
  await (await invites()).deleteOne({ _id });
  for (const user of await users()) if (sameMailbox(user.email) === _id) await erase(String(user._id));
}

/** Leaves the invitation in place, so they can come back. */
export async function deleteAccount(person: Person) {
  if (person.owner) throw new LiveError("not_allowed", "The owner's account can't be deleted here.");
  await erase(person.key);
}
