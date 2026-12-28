import { respond } from "@/lib/live/respond";
import { getStatus } from "@/lib/live/rtt";
import { database } from "@/lib/mongo/database";

export const dynamic = "force-dynamic";

/** Open this in a browser to see whether the token and database work, and what the plan unlocks. */
export function GET() {
  return respond(async () => {
    const problem = (error: unknown) => (error instanceof Error ? error.message : "Unknown problem");
    const [trains, store] = await Promise.all([
      getStatus().catch((error) => ({ connected: false, problem: problem(error) })),
      process.env.MONGODB_URI
        ? database().then((db) => db.command({ ping: 1 })).then(() => "connected", problem)
        : "MONGODB_URI is not set.",
    ]);
    return { ...trains, database: store };
  });
}
