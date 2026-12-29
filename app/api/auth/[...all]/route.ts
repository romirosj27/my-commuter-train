import { getAuth } from "@/lib/accounts/auth";
import { LiveError } from "@/lib/live/rtt";

async function handle(request: Request) {
  try {
    return await (await getAuth()).handler(request);
  } catch (error) {
    if (!(error instanceof LiveError)) throw error;
    // Coming back from Google is a page load, so it needs a page to land on.
    if (request.method === "GET") return Response.redirect(new URL("/commute?error=unavailable", request.url));
    return Response.json({ message: error.message }, { status: 503 });
  }
}

export { handle as GET, handle as POST };
