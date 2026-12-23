import { best, hhmm, lateBy, punctuality } from "@/lib/live/format";
import { reached } from "@/lib/live/progress";
import type { Stop } from "@/lib/live/types";

/** The line of stops, filled in as far as the train has got. */
export function Stops({ stops, from, to }: { stops: Stop[]; from: string; to: string }) {
  const lastReached = stops.findLastIndex(reached);
  const start = stops.findIndex((s) => s.code === from);
  const end = stops.findIndex((s, i) => i > start && s.code === to);

  return (
    <ol className="stops">
      {stops.map((stop, i) => {
        // At the user's own stop, when they arrive matters more than when the train leaves.
        const time = i === end ? (stop.arrival ?? stop.departure) : (stop.departure ?? stop.arrival);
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
  );
}
