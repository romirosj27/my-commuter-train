import { OWNER } from "@/lib/accounts/person";
import { checkAlerts } from "@/lib/alerts/check";
import { notify } from "@/lib/alerts/notify";
import { hasSecret } from "@/lib/alerts/secret";

export const maxDuration = 60;

/**
 * Called every few minutes by an outside timer (see the README). Add ?test=1 to send the owner a
 * test alert, or ?evening=1 to run the evening check now.
 */
export async function POST(request: Request) {
  if (!hasSecret(request)) return Response.json({ error: "Not allowed" }, { status: 401 });
  const url = new URL(request.url);
  try {
    if (url.searchParams.has("test")) {
      const sent = await notify(
        {
          subject: "Test: train alerts are working",
          text: `Train alerts can reach you.\n\nLive times: ${url.origin}`,
        },
        url.origin,
        OWNER,
      );
      return Response.json({ results: [`Test ${sent}`] });
    }
    return Response.json({ results: await checkAlerts(url.origin, url.searchParams.has("evening")) });
  } catch (error) {
    // Details stay in the server log: the caller's log is public.
    console.error("Train alert check failed:", error);
    return Response.json({ error: "Check failed. See the server log." }, { status: 500 });
  }
}
