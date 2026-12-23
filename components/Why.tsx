"use client";

import { useState } from "react";
import { BsSearch } from "react-icons/bs";
import { tellStory } from "@/lib/live/detective";
import type { Cause } from "@/lib/live/types";
import { useLive } from "./useLive";

function Story({ id }: { id: string }) {
  const { data, error } = useLive<{ causes: Cause[] }>(
    `/api/live/why?id=${encodeURIComponent(id)}`,
    300_000,
  );
  if (!data) return <p role="status">{error?.message ?? "Following the trail…"}</p>;
  const story = tellStory(data.causes);
  if (!story.length) return <p role="status">Nothing recorded yet shows where the time was lost.</p>;
  return (
    <ol className="trail" role="status">
      {story.map((line) => <li key={line}>{line}</li>)}
    </ol>
  );
}

/** Asks only when tapped: each train in the chain costs a request. */
export function Why({ id }: { id: string }) {
  const [asked, setAsked] = useState(false);
  return asked ? (
    <div className="tips"><h3>Why it&apos;s late</h3><Story id={id} /></div>
  ) : (
    <button type="button" className="text-button why" onClick={() => setAsked(true)}>
      <BsSearch aria-hidden /> Why is it late?
    </button>
  );
}
