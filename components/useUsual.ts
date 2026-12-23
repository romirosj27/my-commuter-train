"use client";

import { useEffect, useState } from "react";
import type { UsualDay } from "@/lib/live/types";
import { useLive } from "./useLive";

/** Past days for a route. The server adds one per request, so ask often until it has them all. */
export function useUsual(from: string, to: string, wanted = true) {
  const [every, setEvery] = useState(60_000);
  // v=2: phones may hold an offline copy in an older shape.
  const live = useLive<UsualDay>(wanted ? `/api/live/history?from=${from}&to=${to}&v=2` : null, every);
  const filling = live.data?.filling;
  useEffect(() => {
    if (filling !== undefined) setEvery(filling ? 60_000 : 600_000);
  }, [filling]);
  return live;
}
