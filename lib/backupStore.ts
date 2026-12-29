import { type Backup, mergeTrips, readBackup } from "@/lib/backup";
import { LiveError } from "@/lib/live/rtt";
import { database } from "@/lib/mongo/database";

interface BackupDoc {
  _id: string;
  version: number;
  /** JSON, because trip references aren't safe as MongoDB field names. */
  data: string;
}

const collection = async () => (await database()).collection<BackupDoc>("backups");
/** The owner's was saved before there were accounts. */
const idFor = (key: string) => (key === "owner" ? "trips" : key);

export const removeBackup = async (key: string) => (await collection()).deleteOne({ _id: idFor(key) });

/** Adds what one phone sent to someone's saved trips, and returns the result. */
export async function addToBackup(key: string, sent: Backup): Promise<Backup> {
  const backups = await collection();
  const _id = idFor(key);
  // Two phones can save at once: if the other got in first, combine again with what it saved.
  for (let attempt = 0; attempt < 4; attempt++) {
    const saved = await backups.findOne({ _id });
    const before = readBackup(saved ? JSON.parse(saved.data) : null);
    const after = { ...mergeTrips(before, sent), settings: { ...before.settings, ...sent.settings } };
    const data = JSON.stringify(after);
    if (saved?.data === data) return after;
    if (saved) {
      const { modifiedCount } = await backups.updateOne(
        { _id, version: saved.version },
        { $set: { data }, $inc: { version: 1 } },
      );
      if (modifiedCount) return after;
    } else {
      const { upsertedCount } = await backups.updateOne(
        { _id },
        { $setOnInsert: { version: 1, data } },
        { upsert: true },
      );
      if (upsertedCount) return after;
    }
  }
  throw new LiveError("database", "The backup was busy. It will try again.");
}
