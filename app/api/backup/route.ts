import { requireOwner } from "@/lib/alerts/secret";
import { mergeTrips, readBackup } from "@/lib/backup";
import { respond } from "@/lib/live/respond";
import { LiveError } from "@/lib/live/rtt";
import { database } from "@/lib/mongo/database";

interface BackupDoc {
  _id: "trips";
  version: number;
  /** JSON, because trip references aren't safe as MongoDB field names. */
  data: string;
}

const TOO_BIG = 1_000_000;

/** Adds this phone's trips to the saved ones, and returns the result. */
export function POST(request: Request) {
  return respond(async () => {
    requireOwner(request);
    const text = await request.text();
    if (text.length > TOO_BIG) throw new LiveError("bad_request", "There are too many trips to back up.");
    let sent;
    try {
      sent = readBackup(JSON.parse(text));
    } catch {
      throw new LiveError("bad_request", "Those trips can't be read.");
    }

    const backups = (await database()).collection<BackupDoc>("backups");
    // Two phones can save at once: if the other got in first, combine again with what it saved.
    for (let attempt = 0; attempt < 4; attempt++) {
      const saved = await backups.findOne({ _id: "trips" });
      const before = readBackup(saved ? JSON.parse(saved.data) : null);
      const after = { ...mergeTrips(before, sent), settings: { ...before.settings, ...sent.settings } };
      const data = JSON.stringify(after);
      if (saved?.data === data) return after;
      if (saved) {
        const { modifiedCount } = await backups.updateOne(
          { _id: "trips", version: saved.version },
          { $set: { data }, $inc: { version: 1 } },
        );
        if (modifiedCount) return after;
      } else {
        const { upsertedCount } = await backups.updateOne(
          { _id: "trips" },
          { $setOnInsert: { version: 1, data } },
          { upsert: true },
        );
        if (upsertedCount) return after;
      }
    }
    throw new LiveError("database", "The backup was busy. It will try again.");
  });
}
