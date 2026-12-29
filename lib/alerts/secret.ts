import { createHmac, timingSafeEqual } from "node:crypto";
import { LiveError } from "../live/rtt.ts";

function matches(request: Request, value: string): boolean {
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${value}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** Whether the request carries CRON_SECRET, which only the app's owner knows. */
export function hasSecret(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  return Boolean(secret) && matches(request, secret!);
}

/**
 * What an unlocked phone keeps instead of the secret itself. It can't be turned back into the
 * secret or run the alert checks, and changing CRON_SECRET locks every phone again.
 */
export function ownerKey(): string | null {
  const secret = process.env.CRON_SECRET;
  return secret ? createHmac("sha256", secret).update("owner").digest("base64url") : null;
}

export function requireOwner(request: Request) {
  const key = ownerKey();
  if (!key || !matches(request, key)) {
    throw new LiveError("locked", "This phone needs unlocking again.");
  }
}
