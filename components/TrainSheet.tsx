"use client";

import { best, hhmm, lateBy, punctuality } from "@/lib/live/format";
import type { Stop, Train, TrainDetail } from "@/lib/live/types";
import { Sheet } from "./Sheet";
import { useLive } from "./useLive";

const reached = (s: Stop) => Boolean(s.arrival?.happened || s.departure?.happened);

function whereIsIt(stops: Stop[]): string {
  const running = stops.filter((s) => !s.cancelled);
  const last = running.findLastIndex(reached);
  if (last < 0) return running.length ? `Not yet left ${running[0].name}` : "This train is cancelled";
  const here = running[last];
  const next = running[last + 1];
  if (!next) return `Arrived at ${here.name}`;
  return here.departure?.happened
    ? `Between ${here.name} and ${next.name}`
    : `At ${here.name}`;
}

export function TrainSheet({
  train,
  from,
  to,
  onClose,
}: {
  train: Train;
  from: string;
  to: string;
  onClose: () => void;
}) {
  const { data, error } = useLive<TrainDetail>(
    `/api/live/train?id=${encodeURIComponent(train.id)}`,
  );
  const stops = data?.stops ?? [];
  const lastReached = stops.findLastIndex(reached);
  const start = stops.findIndex((s) => s.code === from);
  const end = stops.findIndex((s, i) => i > start && s.code === to);
  const reason = data?.reason ?? train.reason;

  return (
    <Sheet title={`${hhmm(train.departure.planned)} to ${train.terminus}`} onClose={onClose}>
      <p className="muted">
        {train.operatorName}
        {train.headcode && `, train ${train.headcode}`}
      </p>
      {data && <p className="where" aria-live="polite">{whereIsIt(stops)}</p>}
      {reason && <p className="notice">{reason}</p>}
      {(error || data?.stale) && (
        <p className="notice" role="status">
          {error?.message ?? "The live feed isn't answering."}
          {data && ` Showing ${hhmm(data.fetchedAt)} information.`}
        </p>
      )}
      {!data && !error && <p className="muted" role="status">Loading stops…</p>}

      <ol className="stops">
        {stops.map((stop, i) => {
          const time = stop.departure ?? stop.arrival;
          const late = lateBy(time);
          const mine = start >= 0 && end >= 0 && i >= start && i <= end;
          const classes = [
            i <= lastReached ? "passed" : "",
            i === lastReached ? "latest" : "",
            mine ? "mine" : "",
            stop.cancelled ? "cancelled" : "",
          ].join(" ");
          return (
            <li key={`${stop.code}-${i}`} className={classes}>
              <span className="stop-time">{hhmm(time?.planned)}</span>
              <span className="stop-name">
                {stop.name}
                <small className={late !== null && late > 0 ? "late" : undefined}>
                  {stop.cancelled
                    ? "Not stopping here"
                    : late
                      ? `${punctuality(time)}, ${hhmm(best(time))}`
                      : punctuality(time)}
                </small>
              </span>
              {stop.platform && !stop.cancelled && (
                <span className="stop-platform">Plat {stop.platform.name}</span>
              )}
            </li>
          );
        })}
      </ol>
    </Sheet>
  );
}
