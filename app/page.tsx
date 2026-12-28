"use client";

import { useEffect, useState } from "react";
import { BsArrowDownUp, BsArrowRepeat, BsPencil } from "react-icons/bs";
import { Line } from "@/components/Line";
import { Nav } from "@/components/Nav";
import { Notice } from "@/components/Notice";
import { Choices, EarlyWarning, LastTrain, LeaveBy } from "@/components/Notices";
import { RouteSheet } from "@/components/RouteSheet";
import { TrainSheet } from "@/components/TrainSheet";
import { useLive } from "@/components/useLive";
import { useUsual } from "@/components/useUsual";
import { delayOdds } from "@/lib/history/odds";
import { usualKey } from "@/lib/history/usual";
import { isWeekday, londonDate, londonTime, weekdayOf } from "@/lib/live/clock";
import { best, countdown, duration, hhmm, lateBy, punctuality } from "@/lib/live/format";
import { whenToLeave } from "@/lib/live/leave";
import { boardEvery } from "@/lib/live/pace";
import { firstInTrouble, runs, upcoming } from "@/lib/live/planb";
import type { Board, Incoming, Train, Usual } from "@/lib/live/types";
import { DEFAULT_ROUTE, isHomeward, readRoute, type Route, type Swap, swapDirection } from "@/lib/route";
import { readStand, STAND } from "@/lib/stand";
import { operators, stationName } from "@/lib/stations";

const load = (key: string) => {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null");
  } catch {
    return null; // Unreadable settings: fall back to the defaults.
  }
};

function arrivalText(train: Train, to: string): string {
  if (train.arrivalCancelled) return `No longer stops at ${stationName(to)}`;
  if (!train.arrival) return "Arrival time not available";
  const took = duration(best(train.departure), best(train.arrival));
  return `Arrives ${hhmm(best(train.arrival))}${took ? `, ${took}` : ""}`;
}

/** Enough past runs for "usually" to mean something. */
const ENOUGH_RUNS = 3;

const ODDS = { risky: "Risky.", mixed: "Fairly reliable.", good: "Reliable." };

function NextTrain({ train, usual, incoming, walk, from, to, now, onOpen }: {
  train: Train;
  usual?: Usual;
  incoming: Incoming | null;
  walk: number;
  from: string;
  to: string;
  now: number;
  onOpen: () => void;
}) {
  const stand = readStand(from, to, train.operatorCode);
  const usualPlatform =
    !train.platform?.confirmed && usual?.platform && usual.runs >= ENOUGH_RUNS
      ? `Usually platform ${usual.platform}, ${usual.platformRuns} of the last ${usual.runs} times`
      : null;
  const short = train.carriages && usual?.carriages && train.carriages < usual.carriages;
  const late = lateBy(train.departure);
  const odds = delayOdds(train, usual, incoming, weekdayOf(londonDate(now)));
  const leave = whenToLeave(train, walk, now);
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
      <span className="chips">
        <span className={`chip ${late && late > 0 ? "chip-bad" : "chip-dark"}`}>
          {punctuality(train.departure)}
          {late ? `, was ${hhmm(train.departure.planned)}` : ""}
        </span>
        {train.platform?.changed && <span className="chip chip-bad">Platform changed</span>}
        {short && (
          <span className="chip chip-bad">
            Short train: {train.carriages} carriages, usually {usual.carriages}
          </span>
        )}
      </span>
      {train.arrival ? (
        <Line
          from={stationName(from)}
          to={stationName(to)}
          leaves={hhmm(best(train.departure))}
          arrives={hhmm(best(train.arrival))}
          middle={duration(best(train.departure), best(train.arrival))}
        />
      ) : (
        <span>{arrivalText(train, to)}</span>
      )}
      {leave && <LeaveBy leave={leave} />}
      <span className="next-more">
        {odds && <span><b>{ODDS[odds.level]}</b> {odds.text}</span>}
        <span>{train.operatorName} to {train.terminus}</span>
        {usualPlatform && <span>{usualPlatform}</span>}
        {stand && <span>Stand towards {STAND[stand]} for {stationName(to)}</span>}
      </span>
    </button>
  );
}

function TrainRow({ train, to, showCompany, onOpen }: {
  train: Train;
  to: string;
  showCompany: boolean;
  onOpen: () => void;
}) {
  const late = lateBy(train.departure) ?? 0;
  const bad = !runs(train) || late > 0;
  const took = duration(best(train.departure), best(train.arrival));
  const detail = [showCompany && train.operatorName, took].filter(Boolean).join(", ");
  return (
    <li>
      <button type="button" className={`row ${train.cancelled ? "cancelled" : ""}`} onClick={onOpen}>
        <span className="row-main">
          <span className="row-times">
            <span className="row-time">{hhmm(train.departure.planned)}</span>
            {runs(train) && train.arrival && (
              <span className="row-arrives">
                <span className="row-dash" aria-hidden />
                <span className="sr-only">arrives </span>
                {hhmm(best(train.arrival))}
              </span>
            )}
          </span>
          <span className={bad ? "late" : "status"}>
            {train.cancelled
              ? "Cancelled"
              : train.arrivalCancelled
                ? arrivalText(train, to)
                : late > 0
                  ? `Expected ${hhmm(best(train.departure))}`
                  : punctuality(train.departure)}
          </span>
          <small>{train.cancelled ? (train.reason ?? train.operatorName) : detail}</small>
        </span>
        {!train.cancelled && (
          <span className={`row-platform ${train.platform?.changed ? "changed" : ""}`}>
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
  const [swap, setSwap] = useState<Swap | null>(null);
  const [now, setNow] = useState(0);
  const [editing, setEditing] = useState(false);
  const [every, setEvery] = useState(60_000);
  const [openId, setOpenId] = useState<string | null>(null);

  // Saved settings and the clock only exist in the browser, so read them after hydration.
  useEffect(() => {
    setRoute(readRoute(load("route")));
    setSwap(load("swap"));
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 5_000);
    return () => clearInterval(timer);
  }, []);

  const shown = route ?? DEFAULT_ROUTE;
  const homeward = route ? isHomeward(route, swap, now) : false;
  const [from, to] = homeward ? [shown.work, shown.home] : [shown.home, shown.work];
  const query = `from=${from}&to=${to}`;
  const clock = londonTime(now);
  const evening = clock >= "18:00" || clock < "03:30";
  const weekday = isWeekday(londonDate(now));

  const { data, error, loading, refresh } = useLive<Board>(
    route && `/api/live/board?${query}`,
    every,
  );
  const { data: usual } = useUsual(from, to, Boolean(route && weekday));

  const changeRoute = (next: Route) => {
    setRoute(next);
    setSwap(null);
    localStorage.setItem("route", JSON.stringify(next));
    localStorage.removeItem("swap");
    setEditing(false);
  };
  const flip = () => {
    const next = swapDirection(shown, swap, now);
    setSwap(next);
    localStorage.setItem("swap", JSON.stringify(next));
  };

  const all = data?.trains ?? [];
  const trains = all.filter(
    (t) => upcoming(t, now) && (!shown.operator || t.operatorCode === shown.operator),
  );
  const next = trains.find(runs);
  const { data: inbound } = useLive<{ incoming: Incoming | null }>(
    next ? `/api/live/incoming?id=${encodeURIComponent(next.id)}` : null,
    300_000,
  );
  const incoming = inbound?.incoming ?? null;
  const pace = boardEvery(next, now);
  useEffect(() => setEvery(pace), [pace]);
  const rest = trains.filter((t) => t !== next);
  const open = all.find((t) => t.id === openId);
  const company = operators.find((o) => o.code === shown.operator)?.name;
  const problem = firstInTrouble(all, shown.operator, now);
  const old = data && (error || data.stale);

  return (
    <>
      <main>
        <header className="front">
          <div className="route">
            <button type="button" className="route-name" onClick={() => setEditing(true)}>
              <h1>
                {stationName(from)}
                <br />
                to {stationName(to)}
              </h1>
              <span><BsPencil aria-hidden /> Change route</span>
            </button>
            <button type="button" className="icon-button" aria-label="Swap direction" onClick={flip}>
              <BsArrowDownUp aria-hidden className={homeward ? "turned" : undefined} />
            </button>
          </div>

          {next ? (
            <NextTrain
              train={next}
              usual={usual?.trains[usualKey(hhmm(next.departure.planned), next.operatorCode)]}
              incoming={incoming}
              walk={homeward ? shown.walkWork : shown.walkHome}
              from={from}
              to={to}
              now={now}
              onOpen={() => setOpenId(next.id)}
            />
          ) : data || error ? (
            <div className="front-message" role="status">
              <p>
                {data
                  ? trains.length
                    ? `No ${company ?? "direct"} trains are running right now.`
                    : `No ${company ?? "direct"} trains coming up.`
                  : error?.message}
              </p>
              {data && company && (
                <button type="button" className="chip chip-dark chip-button"
                  onClick={() => changeRoute({ ...shown, operator: "" })}>
                  Show every company
                </button>
              )}
              {!data && (
                <button type="button" className="chip chip-dark chip-button" onClick={refresh}>
                  Try again
                </button>
              )}
            </div>
          ) : (
            <div className="next loading" role="status">
              <span className="sr-only">Getting live times…</span>
              <span className="ghost" style={{ width: "45%", height: "1.5rem" }} />
              <span className="ghost" style={{ height: "6rem" }} />
              <span className="ghost" style={{ width: "30%", height: "2rem" }} />
              <span className="ghost" style={{ height: "3rem" }} />
            </div>
          )}
        </header>

        {old && (
          <Notice>
            {error?.message ?? "The live feed isn't answering."} Showing {hhmm(data.fetchedAt)}{" "}
            information, so check the station boards.
          </Notice>
        )}

        {problem && (
          <Choices problem={problem} trains={all} to={to} toWork={!homeward} now={now}
            onOpen={setOpenId} />
        )}
        {next && <EarlyWarning train={next} incoming={incoming} />}
        {route && evening && <LastTrain from={from} to={to} operator={shown.operator} now={now} />}

        {rest.length > 0 && (
          <section aria-labelledby="later">
            <h2 id="later">{next ? "Other trains" : "Trains"}</h2>
            <ul className="rows">
              {rest.map((t) => (
                <TrainRow key={t.id} train={t} to={to} showCompany={!shown.operator}
                  onOpen={() => setOpenId(t.id)} />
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
            Data from{" "}
            <a href="https://www.realtimetrains.co.uk" target="_blank" rel="noreferrer">
              Realtime Trains
            </a>
          </p>
        </footer>

        {editing && (
          <RouteSheet route={shown} onSave={changeRoute} onClose={() => setEditing(false)} />
        )}
        {open && (
          <TrainSheet train={open} from={from} to={to} onClose={() => setOpenId(null)} />
        )}
      </main>
      <Nav />
    </>
  );
}
