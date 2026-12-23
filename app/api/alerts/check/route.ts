import { timingSafeEqual } from "node:crypto";
import { checkAlerts } from "@/lib/alerts/check";
import { sendEmail } from "@/lib/alerts/email";

export const maxDuration = 60;

function allowed(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/**
 * Called every few minutes by .github/workflows/train-alerts.yml. Add ?test=1 for a test
 * email, or ?evening=1 to run the evening check now.
 */
export async function POST(request: Request) {
  if (!allowed(request)) return Response.json({ error: "Not allowed" }, { status: 401 });
  const url = new URL(request.url);
  try {
    if (url.searchParams.has("test")) {
      await sendEmail({
        subject: "Test: train alerts are working",
        text: `Train alerts can reach you.\n\nLive times: ${url.origin}`,
      });
      return Response.json({ results: ["Test email sent"] });
    }
    return Response.json({ results: await checkAlerts(url.origin, url.searchParams.has("evening")) });
  } catch (error) {
    // Details stay in the server log: the caller's log is public.
    console.error("Train alert check failed:", error);
    return Response.json({ error: "Check failed. See the server log." }, { status: 500 });
  }
}
