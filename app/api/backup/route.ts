import { requirePerson } from "@/lib/accounts/current";
import { readBackup } from "@/lib/backup";
import { addToBackup } from "@/lib/backupStore";
import { respond } from "@/lib/live/respond";
import { LiveError } from "@/lib/live/rtt";

const TOO_BIG = 1_000_000;

/** Adds this phone's trips to the person's saved ones, and returns the result. */
export function POST(request: Request) {
  return respond(async () => {
    const { key } = await requirePerson(request);
    const text = await request.text();
    if (text.length > TOO_BIG) throw new LiveError("bad_request", "There are too many trips to back up.");
    let sent;
    try {
      sent = readBackup(JSON.parse(text));
    } catch {
      throw new LiveError("bad_request", "Those trips can't be read.");
    }
    return addToBackup(key, sent);
  });
}
