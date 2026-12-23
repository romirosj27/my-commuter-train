"use client";

import { best, countdown, hhmm, lateBy } from "@/lib/live/format";
import type { Leave } from "@/lib/live/leave";
import { weighUp } from "@/lib/live/options";
import { lastTrain } from "@/lib/live/planb";
import type { Incoming, Train } from "@/lib/live/types";
import { stationName } from "@/lib/stations";
import { Notice } from "./Notice";
import { useLive } from "./useLive";

const name = (t: Train) => `${hhmm(t.departure.planned)} ${t.operatorName}`;

/** The user's choices when their train is in trouble, soonest arrival first. */
export function Choices({ problem, trains, to, toWork, now, onOpen }: {
  problem: Train;
  trains: Train[];
  to: string;
  toWork: boolean;
  now: number;
  onOpen: (id: string) => void;
}) {
  const options = weighUp(problem, trains, now);
  const trouble = problem.cancelled
    ? "is cancelled"
    : problem.arrivalCancelled
      ? `isn't stopping at ${stationName(to)}`
      : `is ${lateBy(problem.departure)} min late`;

  return (
    <Notice bad title={`The ${hhmm(problem.departure.planned)} ${trouble}`}>
      {!options.length && <p>No other direct trains are showing soon.</p>}
      <ul className="choices">
        {options.map(({ train, behind, claim, otherCompany, quickest }) => (
          <li key={train.id}>
            <button type="button" onClick={() => onOpen(train.id)}>
              <b>
                {train === problem ? "Wait for it" : `Take the ${name(train)}`}
                {quickest && options.length > 1 && <span className="chip chip-best">Quickest</span>}
              </b>
              <span>
                Leaves {hhmm(best(train.departure))}
                {train.platform && `, platform ${train.platform.name}`}
                {train.arrival && `, arrives ${hhmm(best(train.arrival))}`}
                {behind !== null && behind > 0 && ` (${behind} min later than planned)`}
              </span>
              {claim && <span>You may be able to claim Delay Repay from {problem.operatorName}.</span>}
              {otherCompany && <span>Check your ticket is valid with {train.operatorName}.</span>}
            </button>
          </li>
        ))}
        {toWork && (
          <li>
            <b>Work from home</b>
            <span>
              If you don&apos;t travel, you can usually get an unused day ticket refunded where you
              bought it. Season tickets are different.
            </span>
          </li>
        )}
      </ul>
    </Notice>
  );
}

/** Speaks up only when the earlier train is likely to make this one later than it already looks. */
export function EarlyWarning({ train, incoming }: { train: Train; incoming: Incoming | null }) {
  if (!incoming || incoming.knockOn < 3 || incoming.knockOn <= (lateBy(train.departure) ?? 0)) {
    return null;
  }
  return (
    <Notice bad title="Your train may leave late">
      It&apos;s still on its way from {incoming.from} and reaches {incoming.at} at{" "}
      {hhmm(incoming.arrives)}. Expect a delay of around {incoming.knockOn} min.
    </Notice>
  );
}

const PACE = {
  wait: "",
  go: "Not left yet? Go now.",
  brisk: "Not left yet? You'll make it if you walk fast.",
  run: "Not left yet? You'd have to run.",
  missed: "Not left yet? You'll probably miss this one.",
};

export function LeaveBy({ leave }: { leave: Leave }) {
  if (leave.pace !== "wait") return <span className="chip chip-bad leave">{PACE[leave.pace]}</span>;
  return (
    <span className="leave">
      <b>Set off by {hhmm(leave.by)}</b>
      {leave.extra >= 3 &&
        `, ${leave.extra} min later than usual. Check again first: late trains can catch up.`}
    </span>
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
    <Notice
      bad={cancelledAfter.length > 0 || Boolean(close)}
      title={last ? `Last train tonight: ${name(last)}` : "No more trains are running tonight"}
    >
      {leaves && `${countdown(leaves, now)}. `}
      {cancelledAfter.length > 0 &&
        `The ${cancelledAfter.map((t) => hhmm(t.departure.planned)).join(" and ")} is cancelled.`}
    </Notice>
  );
}
