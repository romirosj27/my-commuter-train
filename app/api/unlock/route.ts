import { hasSecret, ownerKey } from "@/lib/alerts/secret";
import { respond } from "@/lib/live/respond";
import { LiveError } from "@/lib/live/rtt";

/** Swaps CRON_SECRET for the key an unlocked phone keeps. */
export function POST(request: Request) {
  return respond(async () => {
    if (!hasSecret(request)) {
      throw new LiveError("locked", "That secret doesn't match CRON_SECRET in Vercel.");
    }
    return { key: ownerKey() };
  });
}
