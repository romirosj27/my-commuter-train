"use client";

import { useEffect, useState } from "react";
import { Nav } from "@/components/Nav";
import { SYNCED } from "@/components/session";
import { Account } from "@/components/Account";
import { useUsual } from "@/components/useUsual";
import { perTrip, perYear, pounds, readTicket, type Ticket, TICKETS } from "@/lib/cost";
import { dayScores, rankDays, verdict } from "@/lib/history/odds";
import { loadJourneys, stats } from "@/lib/journeys";
import { duration } from "@/lib/live/format";
import { readRoute, type Route } from "@/lib/route";
import { stationName } from "@/lib/stations";

const read = (key: string) => {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
};

const percent = (share: number) => `${Math.round(share * 100)}%`;

function BestDay({ route }: { route: Route }) {
  const { data: out, error } = useUsual(route.home, route.work);
  const { data: back } = useUsual(route.work, route.home);
  if (!out || !back) return <p role="status">{error?.message ?? "Looking at past trains…"}</p>;

  const ranked = rankDays(dayScores(out, back, route.operator));
  const days = Math.min(out.days, back.days);
  if (!ranked) {
    return (
      <p role="status">
        {out.filling || back.filling
          ? `Collecting past trains: ${days} weekdays so far. Keep the app open for a few minutes.`
          : "There aren't enough past trains on this route yet to compare days."}
      </p>
    );
  }
  return (
    <>
      <p>{verdict(ranked)}</p>
      <ul className="rows days">
        {ranked.map((d) => (
          <li key={d.weekday}>
            <b>{d.name}</b>
            <span>{d.bad} of {d.runs} trains</span>
            <b>{percent(d.bad / d.runs)}</b>
          </li>
        ))}
      </ul>
      <p className="muted">
        Trains that were 10+ min late or cancelled: mornings to {stationName(route.work)}, afternoons
        to {stationName(route.home)}. Based on {days} weekdays
        {days < 20 ? ", so treat it as a hint for now. It improves as the app collects more." : "."}
      </p>
    </>
  );
}

function CostForm({ ticket, onSave }: { ticket: Ticket | null; onSave: (t: Ticket) => void }) {
  const [kind, setKind] = useState<Ticket["kind"]>(ticket?.kind ?? "month");
  const [price, setPrice] = useState(ticket ? String(ticket.price) : "");
  const [daysPerWeek, setDays] = useState(ticket?.daysPerWeek ?? 5);
  const amount = Number(price);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (amount > 0) onSave({ kind, price: amount, daysPerWeek });
      }}
    >
      <label className="field">
        <span>Your ticket</span>
        <select value={kind} onChange={(e) => setKind(e.target.value as Ticket["kind"])}>
          {Object.entries(TICKETS).map(([value, t]) => (
            <option key={value} value={value}>{t.name}</option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>What it costs, in pounds</span>
        <input type="number" inputMode="decimal" min="0.01" step="0.01" required value={price}
          onChange={(e) => setPrice(e.target.value)} />
      </label>
      <label className="field">
        <span>Days you travel each week</span>
        <select value={daysPerWeek} onChange={(e) => setDays(Number(e.target.value))}>
          {[1, 2, 3, 4, 5].map((n) => <option key={n}>{n}</option>)}
        </select>
      </label>
      <button type="submit" className="primary">Work it out</button>
    </form>
  );
}

export default function Commute() {
  const [route, setRoute] = useState<Route | null>(null);
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [editing, setEditing] = useState(false);
  const [lost, setLost] = useState({ minutesLost: 0, moneyBack: 0 });

  // Saved settings only exist in the browser, so read them after hydration.
  useEffect(() => {
    setRoute(readRoute(read("route")));
    setTicket(readTicket(read("ticket")));
    const count = () => setLost(stats(loadJourneys()));
    count();
    window.addEventListener(SYNCED, count);
    return () => window.removeEventListener(SYNCED, count);
  }, []);

  const save = (next: Ticket) => {
    setTicket(next);
    setEditing(false);
    localStorage.setItem("ticket", JSON.stringify(next));
  };

  return (
    <>
      <main>
        <header className="front">
          <div className="journey">
            <h1>My commute</h1>
            {ticket && (
              <dl className="totals">
                <div><dt>Each trip</dt><dd>{pounds(perTrip(ticket))}</dd></div>
                <div><dt>A year, roughly</dt><dd>£{Math.round(perYear(ticket)).toLocaleString("en-GB")}</dd></div>
              </dl>
            )}
          </div>
        </header>
        {route && (
          <div className="padded">
            <section aria-labelledby="best-day">
              <h2 id="best-day">Best day to go in</h2>
              <BestDay route={route} />
            </section>
            <section aria-labelledby="cost">
              <h2 id="cost">What it really costs</h2>
              {ticket && !editing ? (
                <>
                  <ul className="rows days">
                    <li><b>Lost to delays</b><span>{duration(new Date(0).toISOString(), new Date(lost.minutesLost * 60_000).toISOString()) ?? "Nothing yet"}</span></li>
                    <li><b>Paid back to you</b><span>{pounds(lost.moneyBack)}</span></li>
                  </ul>
                  <p className="muted">
                    Delays and refunds come from My trips.
                    {ticket.kind !== "year" && " A year is counted as 46 working weeks."}
                  </p>
                  <button type="button" className="text-button" onClick={() => setEditing(true)}>
                    Change ticket
                  </button>
                </>
              ) : (
                <CostForm ticket={ticket} onSave={save} />
              )}
            </section>
            <Account route={route} />
          </div>
        )}
      </main>
      <Nav />
    </>
  );
}
