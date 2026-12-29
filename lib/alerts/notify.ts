import type { Person } from "@/lib/accounts/person";
import { sendPush } from "@/lib/push/phones";
import { sendEmail } from "./email";
import { type Alert, toMessage } from "./message";

/** Sends an alert every way that's set up. Throws only if none of them worked, so it gets retried. */
export async function notify(alert: Alert, appUrl: string, person: Person): Promise<string> {
  const [push, email] = await Promise.allSettled([
    sendPush(toMessage(alert), appUrl, person.key),
    sendEmail(alert, person.email),
  ]);
  if (push.status === "rejected") console.error("Notifications failed:", push.reason);
  const phones = push.status === "fulfilled" ? push.value.sent : 0;
  if (email.status === "rejected") {
    if (!phones) throw email.reason;
    console.error("Email failed:", email.reason);
  }
  const ways = [
    email.status === "fulfilled" && "email",
    phones && `${phones} ${phones === 1 ? "phone" : "phones"}`,
  ].filter(Boolean);
  return `sent to ${ways.join(" and ")}`;
}
