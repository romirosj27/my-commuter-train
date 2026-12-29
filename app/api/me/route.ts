import { signInReady } from "@/lib/accounts/auth";
import { requirePerson, whoAmI } from "@/lib/accounts/current";
import { deleteAccount } from "@/lib/accounts/people";
import { respond } from "@/lib/live/respond";

/** Who is signed in on this phone, or null. */
export async function GET(request: Request) {
  let cookies: string[] = [];
  const response = await respond(async () => {
    const found = await whoAmI(request);
    cookies = found.cookies;
    const { me } = found;
    return {
      ready: signInReady(),
      me: me && { id: me.person.key, name: me.name, email: me.email, owner: me.person.owner },
    };
  });
  for (const cookie of cookies) response.headers.append("Set-Cookie", cookie);
  return response;
}

/** Deletes the account and everything saved with it. */
export function DELETE(request: Request) {
  return respond(async () => {
    await deleteAccount(await requirePerson(request));
    return { deleted: true };
  });
}
