/** Lays out the choices when the user's train is in trouble. */
import { claimFrom } from "../stations.ts";
import { best } from "./format.ts";
import { quickest, runs, upcoming } from "./planb.ts";
import type { Train } from "./types";

export interface Option {
  train: Train;
  /** Minutes later than the original timetabled arrival, if both are known. */
  behind: number | null;
  /** Late enough to claim from the company that ran the troubled train. */
  claim: boolean;
  /** Another company's train, so the ticket may not cover it. */
  otherCompany: boolean;
  quickest: boolean;
}

/** The user's own train if it runs, the next with the same company, and the quickest of all. */
export function weighUp(problem: Train, trains: Train[], now: number): Option[] {
  const catchable = trains.filter((t) => runs(t) && upcoming(t, now));
  const sameCompany = catchable.filter(
    (t) => t !== problem && t.operatorCode === problem.operatorCode,
  );
  const fastest = quickest(catchable, now);
  const picks = new Set(
    [catchable.find((t) => t === problem), quickest(sameCompany, now), fastest].filter(
      (t): t is Train => Boolean(t),
    ),
  );
  const due = problem.arrival?.planned;
  return [...picks]
    .map((train) => {
      const arrives = best(train.arrival);
      const behind =
        due && arrives ? Math.round((Date.parse(arrives) - Date.parse(due)) / 60_000) : null;
      return {
        train,
        behind,
        claim: behind !== null && behind >= claimFrom(problem.operatorCode),
        otherCompany: train.operatorCode !== problem.operatorCode,
        quickest: train === fastest,
      };
    })
    .sort((a, b) =>
      (best(a.train.arrival) ?? "9").localeCompare(best(b.train.arrival) ?? "9"),
    );
}
