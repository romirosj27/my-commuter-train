"use client";

import { best, countdown, hhmm, lateBy } from "@/lib/live/format";
import { lastTrain, type PlanB } from "@/lib/live/planb";
import type { Incoming, Train } from "@/lib/live/types";
import { stationName } from "@/lib/stations";
import { useLive } from "./useLive";

const name = (t: Train) => `${hhmm(t.departure.planned)} ${t.operatorName}`;

export function PlanBNotice({ found, operator, to, onOpen }: {
  found: PlanB;
  operator: string;
  to: string;
  onOpen: (id: string) => void;
}) {
  const { problem, plan } = found;
  const trouble = problem.cancelled
    ? "is cancelled"
    : problem.arrivalCancelled
      ? `isn't stopping at ${stationName(to)}`
      : `is ${lateBy(problem.departure)} min late`;

  return (
    <div className="notice bad" role="status">
      <b>The {hhmm(problem.departure.planned)} {trouble}</b>
      {!plan && <p>No other direct trains are showing soon.</p>}
      {plan === problem && <p>Waiting for it is still the quickest way there.</p>}
      {plan && plan !== problem && (
        <>
          <p>
            Plan B: the {name(plan)}
            {plan.platform && ` from platform ${plan.platform.name}`}
            {plan.arrival && `, arriving ${hhmm(best(plan.arrival))}`}.
            {operator && plan.operatorCode !== operator &&
              ` Check your ticket is valid with ${plan.operatorName}.`}
          </p>
          <button type="button" className="text-button" onClick={() => onOpen(plan.id)}>
            See this train
          </button>
        </>
      )}
    </div>
  );
}

/** Speaks up only when the earlier train is likely to make this one later than it already looks. */
export function EarlyWarning({ train }: { train: Train }) {
  const { data } = useLive<{ incoming: Incoming | null }>(
    `/api/live/incoming?id=${encodeURIComponent(train.id)}`,
    120_000,
  );
  const incoming = data?.incoming;
  if (!incoming || incoming.knockOn < 3 || incoming.knockOn <= (lateBy(train.departure) ?? 0)) {
    return null;
  }
  return (
    <p className="notice bad" role="status">
      <b>Your train may leave late</b>
      It&apos;s still on its way from {incoming.from} and reaches {incoming.at} at{" "}
      {hhmm(incoming.arrives)}. Expect a delay of around {incoming.knockOn} min.
    </p>
  );
}

export function LastTrain({ from, to, operator, now }: {
  from: string;
  to: string;
  operator: string;
  now: number;
}) {
  const { data } = useLive<{ trains: Train[] }>(`/api/live/last?from=${from}&to=${to}`, 300_000);
  if (!data) return null;
  const { last, cancelledAfter } = lastTrain(data.trains, operator, now);
  if (!last && !cancelledAfter.length) return null;
  const leaves = last && best(last.departure);
  const close = leaves && Date.parse(leaves) - now < 90 * 60_000;
  return (
    <p className={`notice ${cancelledAfter.length || close ? "bad" : ""}`} role="status">
      <b>
        {last ? `Last train tonight: ${name(last)}` : "No more trains are running tonight"}
      </b>
      {leaves && `${countdown(leaves, now)}. `}
      {cancelledAfter.length > 0 &&
        `The ${cancelledAfter.map((t) => hhmm(t.departure.planned)).join(" and ")} is cancelled.`}
    </p>
  );
}
