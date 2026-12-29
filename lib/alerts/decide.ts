/** Decides what is worth an email. No I/O here, so every rule can be tested. */
import { best, hhmm, lateBy } from "../live/format.ts";
import { isTrouble } from "../live/planb.ts";
import type { Incoming, Train } from "../live/types";

/** What the user was last told (or first saw) about today's train. */
export interface AlertState {
  missing: boolean;
  cancelled: boolean;
  skipsStop: boolean;
  /** Minutes late in the last email; 0 if no delay has been reported. */
  late: number;
  platform: string | null;
  /** Told that the train's previous trip is running late. */
  warned?: boolean;
}

export const NOTHING_SENT: AlertState = {
  missing: false,
  cancelled: false,
  skipsStop: false,
  late: 0,
  platform: null,
};

export interface Change {
  headline: string;
  detail?: string;
}

/** A delay is worth an email from this many minutes, and again each time it grows by as much. */
const DELAY_STEP = 5;
/** After a delay email, recovering this much matters: the train may leave before you expect. */
const RECOVERY_STEP = 3;

export function decide(train: Train | null, before: AlertState, toName: string, incoming: Incoming | null = null) {
  const changes: Change[] = [];
  const state = { ...before };

  if (!train) {
    if (!before.missing && !before.cancelled) {
      state.missing = true;
      changes.push({
        headline: "not in today's live times",
        detail: "It may be cancelled or running at a different time today. Check before you travel.",
      });
    }
    return { state, changes };
  }

  if (before.missing) {
    state.missing = false;
    if (!train.cancelled) changes.push({ headline: "back in the live times" });
  }

  if (train.cancelled) {
    state.cancelled = true;
    if (!before.cancelled) changes.push({ headline: "cancelled", detail: train.reason ?? undefined });
    return { state, changes };
  }
  if (before.cancelled) {
    state.cancelled = false;
    changes.push({ headline: "running again after being cancelled" });
  }

  state.skipsStop = train.arrivalCancelled;
  if (train.arrivalCancelled !== before.skipsStop) {
    changes.push({
      headline: train.arrivalCancelled
        ? `no longer stopping at ${toName}`
        : `stopping at ${toName} again`,
    });
  }

  const late = lateBy(train.departure);
  if (late !== null) {
    const expected = `Now expected to leave at ${hhmm(best(train.departure))}.`;
    if (late - before.late >= DELAY_STEP) {
      state.late = late;
      changes.push({
        headline: `${late} min late`,
        detail: [expected, train.reason].filter(Boolean).join(" "),
      });
    } else if (before.late > 0 && before.late - late >= RECOVERY_STEP) {
      state.late = Math.max(late, 0);
      changes.push({
        headline: late > 0 ? `now only ${late} min late` : "back on time",
        detail: expected,
      });
    }
  }

  // Only useful before the delay shows up on the train itself.
  if (incoming && incoming.knockOn >= DELAY_STEP && state.late === 0 && !before.warned) {
    state.warned = true;
    changes.push({
      headline: "may leave late",
      detail:
        `It's still on its way from ${incoming.from} and reaches ${incoming.at} at ` +
        `${hhmm(incoming.arrives)}. Expect a delay of around ${incoming.knockOn} min.`,
    });
  }

  if (train.platform) {
    const { name, changed } = train.platform;
    if (before.platform ? name !== before.platform : changed) {
      changes.push({ headline: `now from platform ${name}` });
    }
    state.platform = name;
  }

  return { state, changes };
}

export interface Watch {
  from: string;
  to: string;
  /** Timetabled departure, UK time, as HH:MM. */
  time: string;
  /** 1 (Monday) to 5. */
  days: number[];
}

/** Reads e.g. "NCL-YRK 07:00, YRK-NCL 17:05". */
export function parseWatches(value: string, isStation: (code: string) => boolean): Watch[] {
  return value
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const [, from, to, time] =
        /^([A-Z]{3})-([A-Z]{3}) ((?:[01]\d|2[0-3]):[0-5]\d)$/.exec(part.toUpperCase()) ?? [];
      if (!time || from === to || !isStation(from) || !isStation(to)) {
        throw new Error(`ALERT_TRAINS has "${part}". Write each train like NCL-YRK 07:00.`);
      }
      return { from, to, time, days: [1, 2, 3, 4, 5] };
    });
}

export function writeEmail(
  watch: Watch,
  names: { from: string; to: string },
  changes: Change[],
  train: Train | null,
  alternatives: Train[],
  appUrl: string,
) {
  const title = `${watch.time} ${names.from} to ${names.to}`;
  const lines = changes.map((c) => `${title}: ${c.headline}.${c.detail ? `\n${c.detail}` : ""}`);

  if (train && !train.cancelled) {
    lines.push(
      `Leaves ${hhmm(best(train.departure))}, platform ${train.platform?.name ?? "not known yet"}` +
        (train.arrival && !train.arrivalCancelled
          ? `, arrives ${hhmm(best(train.arrival))}.`
          : "."),
    );
  }
  if (alternatives.length) {
    // They come quickest first, so the first is Plan B when the usual train is in trouble.
    lines.push(
      (!train || isTrouble(train) ? "Plan B, quickest first:\n" : "Other trains:\n") +
        alternatives
          .map((t) => {
            const arrives = t.arrival ? `, arrives ${hhmm(best(t.arrival))}` : "";
            return `${hhmm(best(t.departure))} ${t.operatorName}${arrives}`;
          })
          .join("\n"),
    );
  }
  lines.push(`Live times: ${appUrl}`);
  return {
    subject: `${title}: ${changes.map((c) => c.headline).join(", ")}`,
    text: lines.join("\n\n"),
  };
}
