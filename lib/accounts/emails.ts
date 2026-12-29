/** Comparing email addresses. No I/O here, so it can be tested. */

/** One spelling per mailbox: Gmail ignores capitals, dots and anything after a plus. */
export function sameMailbox(email: string): string {
  const [name = "", host = ""] = email.trim().toLowerCase().split("@");
  if (!["gmail.com", "googlemail.com"].includes(host)) return `${name}@${host}`;
  return `${name.split("+")[0].replaceAll(".", "")}@gmail.com`;
}

export const looksLikeEmail = (value: unknown): value is string =>
  typeof value === "string" && value.length <= 254 && /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/.test(value.trim());

/** The person who runs this app, set by OWNER_EMAIL. */
export const isOwnerEmail = (email: string) =>
  looksLikeEmail(process.env.OWNER_EMAIL) && sameMailbox(email) === sameMailbox(process.env.OWNER_EMAIL);
