"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { best, hhmm, lateBy, punctuality } from "@/lib/live/format";
import { progress, whereIsIt } from "@/lib/live/progress";
import type { TrainDetail } from "@/lib/live/types";
import { stationName } from "@/lib/stations";
import { journeyPath, runningText, share } from "./share";
import { Stops } from "./Stops";
import { useLive } from "./useLive";

const minutesTo = (iso: string | null, now: number) =>
  iso ? Math.max(0, Math.ceil((Date.parse(iso) - now) / 60_000)) : null;

function KeepAwake() {
  const [on, setOn] = useState(false);
  const [able, setAble] = useState(false);
  useEffect(() => setAble("wakeLock" in navigator), []);

  useEffect(() => {
    if (!on) return;
    let lock: WakeLockSentinel | null = null;
    let done = false;
    // The phone drops the lock whenever the app is hidden, so ask again on return.
    const hold = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        lock = await navigator.wakeLock.request("screen");
        if (done) lock.release();
      } catch {
        setOn(false); // Refused, usually by low power mode.
      }
    };
    hold();
    document.addEventListener("visibilitychange", hold);
    return () => {
      done = true;
      document.removeEventListener("visibilitychange", hold);
      lock?.release();
    };
  }, [on]);

  if (!able) return null;
  return (
    <label className="check">
      <input type="checkbox" checked={on} onChange={(e) => setOn(e.target.checked)} />
      Keep the screen on
    </label>
  );
}

export function JourneyView({ id, from, to, shared }: {
  id: string;
  from: string;
  to: string;
  /** Opened by someone following the journey, not the person on the train. */
  shared: boolean;
}) {
  const [now, setNow] = useState(0);
  const [said, setSaid] = useState("");
  useEffect(() => {
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 5_000);
    return () => clearInterval(timer);
  }, []);

  const { data, error } = useLive<TrainDetail>(`/api/live/train?id=${encodeURIComponent(id)}`);
  const stops = data?.stops ?? [];
  const { stage, start, end, next, stopsBefore } = progress(stops, from, to, now);
  const arrival = end?.arrival ?? null;
  const left = minutesTo(best(arrival), now);
  const place = stationName(to);
  const ready = stage === "get-ready" && !shared;

  useEffect(() => {
    if (ready) navigator.vibrate?.([300, 150, 300]);
  }, [ready]);

  const heading = {
    unknown: "Train details aren't available",
    cancelled: `This train isn't running to ${place}`,
    waiting: `Not yet left ${stationName(from)}`,
    travelling: shared ? `On the way to ${place}` : `Next stop ${next?.name}`,
    "get-ready": shared ? `Nearly at ${place}` : `Get ready for ${place}`,
    arrived: `Arrived at ${place}`,
  }[stage];

  return (
    <main>
      <header className={`front ${ready ? "ready" : ""}`}>
        <div className="front-top">
          <Link href="/">{shared ? "Live trains" : "Back to trains"}</Link>
        </div>
        <div className="journey" aria-live="polite">
          <h1>{data ? heading : (error?.message ?? "Finding the train…")}</h1>
          {end && arrival && stage !== "cancelled" && (
            <>
              <span className="next-time">{hhmm(best(arrival))}</span>
              <p>
                {stage === "arrived"
                  ? `At ${place}`
                  : `Arrives at ${place}${left === null ? "" : ` in ${left} min`}`}
                {end.platform && `, platform ${end.platform.name}`}
              </p>
              <p>{punctuality(arrival)}</p>
            </>
          )}
          {stage === "waiting" && start && (
            <p>
              Leaves {hhmm(best(start.departure))}
              {start.platform && `, platform ${start.platform.name}`}
            </p>
          )}
          {!shared && (stage === "travelling" || stage === "get-ready") && (
            <p>
              {stopsBefore
                ? `${stopsBefore} ${stopsBefore === 1 ? "stop" : "stops"} before yours`
                : "Yours is the next stop"}
            </p>
          )}
        </div>
      </header>

      {(error || data?.stale) && data && (
        <p className="notice" role="status">
          {error?.message ?? "The live feed isn't answering."} Showing {hhmm(data.fetchedAt)}{" "}
          information.
        </p>
      )}
      {data && (
        <div className="padded">
          {!shared && stage !== "arrived" && <KeepAwake />}
          {!shared && stage !== "cancelled" && stage !== "unknown" && (
            <div className="actions">
              {stage === "arrived" ? (
                <Link href="/trips" className="primary grid place-items-center">
                  {(lateBy(arrival) ?? 0) >= 15 ? "See if you can claim" : "See my trips"}
                </Link>
              ) : (
                <button type="button" className="secondary"
                  onClick={async () =>
                    setSaid(await share(
                      runningText(from, to, start?.departure ?? null, arrival),
                      journeyPath(id, from, to, true),
                    ))}>
                  Share live journey
                </button>
              )}
            </div>
          )}
          {said && <p className="muted" role="status">{said}</p>}
          {data.reason && <p className="notice !mx-0">{data.reason}</p>}
          <p className="where">{whereIsIt(stops)}</p>
          <Stops stops={stops} from={from} to={to} />
          <p className="muted">Updated {hhmm(data.fetchedAt)}</p>
        </div>
      )}
    </main>
  );
}
