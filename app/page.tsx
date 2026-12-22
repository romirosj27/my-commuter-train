"use client";

import { useEffect, useState } from "react";
import { BsArrowDownUp, BsArrowRepeat } from "react-icons/bs";
import { RouteSheet, type Route } from "@/components/RouteSheet";
import { TrainSheet } from "@/components/TrainSheet";
import { useLive } from "@/components/useLive";
import { best, countdown, duration, hhmm, lateBy, punctuality } from "@/lib/live/format";
import type { Board, Train } from "@/lib/live/types";
import { operators, stationName } from "@/lib/stations";

const DEFAULT_ROUTE: Route = { from: "NCL", to: "YRK", operator: "TP" };
const ROUTE_KEY = "route";

function loadRoute(): Route {
  try {
    const saved = JSON.parse(localStorage.getItem(ROUTE_KEY) ?? "null");
    if (saved?.from && saved?.to) return { ...DEFAULT_ROUTE, ...saved };
  } catch {
    // Unreadable settings: fall back to the default commute.
  }
  return DEFAULT_ROUTE;
}

/** Still catchable: not recorded as gone, and not more than two minutes past its latest time. */
function upcoming(train: Train, now: number): boolean {
  const leaves = best(train.departure);
  if (train.departure.happened || !leaves) return false;
  return Date.parse(leaves) > now - 2 * 60_000;
}

function arrivalText(train: Train, to: string): string {
  if (train.arrivalCancelled) return `No longer stops at ${stationName(to)}`;
  if (!train.arrival) return "Arrival time not available";
  const took = duration(best(train.departure), best(train.arrival));
  return `Arrives ${hhmm(best(train.arrival))}${took ? `, ${took}` : ""}`;
}

function NextTrain({ train, to, now, onOpen }: {
  train: Train;
  to: string;
  now: number;
  onOpen: () => void;
}) {
  const late = lateBy(train.departure);
  return (
    <button type="button" className="next" onClick={onOpen}>
      <span className="next-count">
        {train.atPlatform ? "At the platform" : countdown(best(train.departure)!, now)}
      </span>
      <span className="next-main">
        <span className="next-time">{hhmm(best(train.departure))}</span>
        <span className="platform">
          <small>Platform</small>
          <b>{train.platform?.name ?? "?"}</b>
        </span>
      </span>
      <span className="next-status">
        {punctuality(train.departure)}
        {late ? `, was ${hhmm(train.departure.planned)}` : ""}
      </span>
      {train.platform?.changed && <span className="next-alert">Platform changed</span>}
      <span className={train.arrivalCancelled ? "next-alert" : undefined}>
        {arrivalText(train, to)}
      </span>
      <span>{train.operatorName} to {train.terminus}</span>
    </button>
  );
}

function TrainRow({ train, to, onOpen }: { train: Train; to: string; onOpen: () => void }) {
  const late = lateBy(train.departure) ?? 0;
  const bad = train.cancelled || train.arrivalCancelled || late > 0;
  return (
    <li>
      <button type="button" className={`row ${train.cancelled ? "cancelled" : ""}`} onClick={onOpen}>
        <span className="row-time">{hhmm(train.departure.planned)}</span>
        <span className="row-main">
          <span className={bad ? "late" : "status"}>
            {train.cancelled
              ? "Cancelled"
              : late > 0
                ? `Expected ${hhmm(best(train.departure))}`
                : punctuality(train.departure)}
          </span>
          <small>
            {train.cancelled ? (train.reason ?? train.operatorName) : arrivalText(train, to)}
          </small>
        </span>
        {!train.cancelled && (
          <span className={`row-platform ${train.platform?.changed ? "late" : ""}`}>
            <small>Plat</small>
            {train.platform?.name ?? "–"}
          </span>
        )}
      </button>
    </li>
  );
}

export default function Home() {
  const [route, setRoute] = useState<Route | null>(null);
  const [now, setNow] = useState(0);
  const [editing, setEditing] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);

  // Saved settings and the clock only exist in the browser, so read them after hydration.
  useEffect(() => {
    setRoute(loadRoute());
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 5_000);
    return () => clearInterval(timer);
  }, []);

  const { data, error, loading, refresh } = useLive<Board>(
    route && `/api/live/board?from=${route.from}&to=${route.to}`,
  );

  const changeRoute = (next: Route) => {
    setRoute(next);
    localStorage.setItem(ROUTE_KEY, JSON.stringify(next));
    setEditing(false);
  };

  const shown = route ?? DEFAULT_ROUTE;
  const trains = (data?.trains ?? []).filter(
    (t) => upcoming(t, now) && (!shown.operator || t.operatorCode === shown.operator),
  );
  const next = trains.find((t) => !t.cancelled && !t.arrivalCancelled);
  const rest = trains.filter((t) => t !== next);
  const open = data?.trains.find((t) => t.id === openId);
  const company = operators.find((o) => o.code === shown.operator)?.name;
  const old = data && (error || data.stale);

  return (
    <main>
      <header className="front">
        <div className="route">
          <button type="button" className="route-name" onClick={() => setEditing(true)}>
            <h1>
              {stationName(shown.from)}
              <br />
              to {stationName(shown.to)}
            </h1>
            <span>Change route</span>
          </button>
          <button
            type="button"
            className="icon-button"
            aria-label="Swap direction"
            onClick={() => changeRoute({ ...shown, from: shown.to, to: shown.from })}
          >
            <BsArrowDownUp aria-hidden />
          </button>
        </div>

        {next ? (
          <NextTrain train={next} to={shown.to} now={now} onOpen={() => setOpenId(next.id)} />
        ) : (
          <p className="front-message" role="status">
            {data
              ? `No ${company ?? "direct"} trains coming up.`
              : (error?.message ?? "Getting live times…")}
            {data && company && (
              <button type="button" className="text-button"
                onClick={() => changeRoute({ ...shown, operator: "" })}>
                Show every company
              </button>
            )}
          </p>
        )}
      </header>

      {old && (
        <p className="notice" role="status">
          {error?.message ?? "The live feed isn't answering."} Showing {hhmm(data.fetchedAt)}{" "}
          information, so check the station boards.
        </p>
      )}

      {rest.length > 0 && (
        <section aria-labelledby="later">
          <h2 id="later">{next ? "Other trains" : "Trains"}</h2>
          <ul className="rows">
            {rest.map((t) => (
              <TrainRow key={t.id} train={t} to={shown.to} onOpen={() => setOpenId(t.id)} />
            ))}
          </ul>
        </section>
      )}

      <footer>
        <button type="button" className="refresh" onClick={refresh} disabled={loading}>
          <BsArrowRepeat aria-hidden className={loading ? "spin" : undefined} />
          {data ? `Updated ${hhmm(data.fetchedAt)}` : "Refresh"}
        </button>
        <p>
          Live data from{" "}
          <a href="https://www.realtimetrains.co.uk" target="_blank" rel="noreferrer">
            Realtime Trains
          </a>
        </p>
      </footer>

      {editing && (
        <RouteSheet route={shown} onSave={changeRoute} onClose={() => setEditing(false)} />
      )}
      {open && (
        <TrainSheet train={open} from={shown.from} to={shown.to} onClose={() => setOpenId(null)} />
      )}
    </main>
  );
}
