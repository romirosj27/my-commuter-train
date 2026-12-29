import type { Filter } from "mongodb";
import { generateVAPIDKeys, type PushSubscription, sendNotification } from "web-push";
import { database } from "@/lib/mongo/database";

interface Phone {
  /** The address Apple or Google gave this phone. */
  _id: string;
  keys: PushSubscription["keys"];
  addedAt: Date;
  /** Whose alerts it gets. Missing on phones added before there were accounts, which are the owner's. */
  person?: string;
}
interface Keys {
  _id: "vapid";
  publicKey: string;
  privateKey: string;
}

const phones = async () => (await database()).collection<Phone>("pushPhones");

/** This app's identity to Apple and Google. Made once and kept, or every phone would have to rejoin. */
async function appKeys(): Promise<Keys> {
  const settings = (await database()).collection<Keys>("pushKeys");
  const saved = await settings.findOne({ _id: "vapid" });
  if (saved) return saved;
  await settings.updateOne(
    { _id: "vapid" },
    { $setOnInsert: generateVAPIDKeys() },
    { upsert: true },
  );
  return (await settings.findOne({ _id: "vapid" }))!;
}

export const publicKey = async () => (await appKeys()).publicKey;

/** Null unless it looks like a real subscription from a push service. */
export function readSubscription(value: unknown): PushSubscription | null {
  const s = value as PushSubscription | null;
  if (typeof s?.endpoint !== "string" || s.endpoint.length > 2000) return null;
  if (typeof s.keys?.p256dh !== "string" || typeof s.keys.auth !== "string") return null;
  if (!URL.canParse(s.endpoint) || new URL(s.endpoint).protocol !== "https:") return null;
  return { endpoint: s.endpoint, keys: { p256dh: s.keys.p256dh, auth: s.keys.auth } };
}

export async function addPhone({ endpoint, keys }: PushSubscription, person: string) {
  await (await phones()).updateOne(
    { _id: endpoint },
    { $set: { keys, person, addedAt: new Date() } },
    { upsert: true },
  );
}

export async function removePhone(endpoint: string) {
  await (await phones()).deleteOne({ _id: endpoint });
}

const phonesOf = (person: string): Filter<Phone> =>
  person === "owner" ? { $or: [{ person }, { person: { $exists: false } }] } : { person };

export const removePhonesOf = async (person: string) => (await phones()).deleteMany(phonesOf(person));

export interface Message {
  title: string;
  body: string;
}

/** Sends to one phone, or all of someone's. Returns how many got it, and forgets phones that have left. */
export async function sendPush(message: Message, appUrl: string, to: string | { _id: string }) {
  const list = await (await phones()).find(typeof to === "string" ? phonesOf(to) : to).toArray();
  if (!list.length) return { sent: 0, failed: 0 };
  const { publicKey, privateKey } = await appKeys();
  // Push services want a contact address, and refuse plain http.
  const subject = appUrl.startsWith("https:") ? appUrl : "https://localhost";

  const results = await Promise.all(
    list.map(async ({ _id, keys }) => {
      try {
        await sendNotification({ endpoint: _id, keys }, JSON.stringify(message), {
          vapidDetails: { subject, publicKey, privateKey },
          TTL: 3600, // News about a train is no use much later.
          urgency: "high",
          timeout: 10_000,
        });
        return "sent";
      } catch (error) {
        const status = (error as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) {
          await removePhone(_id);
          return "left";
        }
        console.error("Notification failed:", status ?? (error as Error).message);
        return "failed";
      }
    }),
  );
  return {
    sent: results.filter((r) => r === "sent").length,
    failed: results.filter((r) => r === "failed").length,
  };
}
