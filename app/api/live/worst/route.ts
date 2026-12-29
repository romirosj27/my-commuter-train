import { after } from "next/server";
import { checkForViewer, getWorst } from "@/lib/delays/store";
import { respond } from "@/lib/live/respond";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** Answers from what's saved, then freshens it for next time. */
export function GET() {
  return respond(async () => {
    const found = await getWorst();
    after(() => checkForViewer().catch((error) => console.error("Delays not updated:", error)));
    return found;
  });
}
