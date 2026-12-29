import { requireOwner } from "@/lib/accounts/current";
import { invite, listInvites, uninvite } from "@/lib/accounts/people";
import { respond } from "@/lib/live/respond";

/** The invite list. Each change returns the new list. */
const change = (job: (email: unknown) => Promise<void>) => (request: Request) =>
  respond(async () => {
    await requireOwner(request);
    await job((await request.json().catch(() => null))?.email);
    return listInvites();
  });

export const POST = change(invite);
export const DELETE = change(uninvite);

export function GET(request: Request) {
  return respond(async () => {
    await requireOwner(request);
    return listInvites();
  });
}
