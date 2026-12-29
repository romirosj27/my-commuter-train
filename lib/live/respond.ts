import { LiveError } from "./rtt";
import type { LiveErrorCode } from "./types";

const STATUS: Record<LiveErrorCode, number> = {
  bad_request: 400,
  not_found: 404,
  rate_limited: 429,
  auth: 502,
  upstream: 502,
  not_configured: 503,
  database: 503,
  signed_out: 401,
  not_allowed: 403,
};

export async function respond(load: () => Promise<unknown>): Promise<Response> {
  const headers = { "Cache-Control": "no-store" };
  try {
    return Response.json(await load(), { headers });
  } catch (error) {
    const known = error instanceof LiveError;
    if (!known) console.error("Live data request failed:", error);
    const code = known ? error.code : "upstream";
    const message = known ? error.message : "Something went wrong. Trying again shortly.";
    return Response.json({ error: { code, message } }, { status: STATUS[code], headers });
  }
}
