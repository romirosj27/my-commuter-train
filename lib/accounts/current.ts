import { LiveError } from "@/lib/live/rtt";
import { getAuth, signInReady } from "./auth";
import { isOwnerEmail } from "./emails";
import { mayEnter } from "./invites";
import { OWNER, type Person } from "./person";

interface Current {
  person: Person;
  name: string;
  email: string;
}

const describe = ({ id, name, email }: { id: string; name: string; email: string }): Current => ({
  person: isOwnerEmail(email) ? OWNER : { key: id, email, owner: false },
  name,
  email,
});

/** Who is signed in, and cookies to send back that keep them signed in while they use the app. */
export async function whoAmI(request: Request): Promise<{ me: Current | null; cookies: string[] }> {
  if (!signInReady()) return { me: null, cookies: [] };
  const { headers, response } = await (await getAuth()).api.getSession({
    headers: request.headers,
    returnHeaders: true,
  });
  const user = response?.user;
  return {
    me: user && (await mayEnter(user.email)) ? describe(user) : null,
    cookies: headers.getSetCookie(),
  };
}

export async function requirePerson(request: Request): Promise<Person> {
  const session = signInReady()
    ? await (await getAuth()).api.getSession({ headers: request.headers, query: { disableRefresh: true } })
    : null;
  if (!session || !(await mayEnter(session.user.email))) {
    throw new LiveError("signed_out", "You need to sign in again.");
  }
  return describe(session.user).person;
}

export async function requireOwner(request: Request) {
  if (!(await requirePerson(request)).owner) {
    throw new LiveError("not_allowed", "Only the app's owner can do that.");
  }
}
