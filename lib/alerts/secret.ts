import { timingSafeEqual } from "node:crypto";

/** Whether the request carries CRON_SECRET, which only the timer that runs the checks knows. */
export function hasSecret(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}
