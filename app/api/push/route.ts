import { requirePerson } from "@/lib/accounts/current";
import { respond } from "@/lib/live/respond";
import { LiveError } from "@/lib/live/rtt";
import { addPhone, publicKey, readSubscription, removePhone, sendPush } from "@/lib/push/phones";

export const dynamic = "force-dynamic";

export function GET() {
  return respond(async () => ({ publicKey: await publicKey() }));
}

/** Adds a phone. It gets the alerts of whoever is signed in. */
export function POST(request: Request) {
  return respond(async () => {
    const { key } = await requirePerson(request);
    const subscription = readSubscription(await request.json().catch(() => null));
    if (!subscription) throw new LiveError("bad_request", "This phone couldn't be added.");
    await addPhone(subscription, key);
    const { sent } = await sendPush(
      { title: "Notifications are on", body: "You'll hear here when something is wrong with your train." },
      new URL(request.url).origin,
      { _id: subscription.endpoint },
    );
    if (!sent) {
      await removePhone(subscription.endpoint);
      throw new LiveError("upstream", "The test notification couldn't be sent. Try again.");
    }
    return { on: true };
  });
}

/** Only the phone itself knows its endpoint, so that is proof enough to leave. */
export function DELETE(request: Request) {
  return respond(async () => {
    const body = await request.json().catch(() => null);
    if (typeof body?.endpoint !== "string") throw new LiveError("bad_request", "No phone given.");
    await removePhone(body.endpoint);
    return { on: false };
  });
}
