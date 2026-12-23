"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { share } from "@/components/share";
import {
  canClaim, claimBy, type Journey, loadJourneys, needsOutcome, saveJourneys, settle, stats,
} from "@/lib/journeys";
import { hhmm } from "@/lib/live/format";
import { claimFrom, operators, stationName } from "@/lib/stations";

const day = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", {
    weekday: "short", day: "numeric", month: "short", timeZone: "Europe/London",
  });

function outcome(j: Journey): string {
  if (j.outcome === "cancelled") return "Cancelled";
  if (j.outcome === "unknown") return "Arrival wasn't recorded";
  if (j.outcome === "pending") return "Not arrived yet";
  if (j.late === null) return "Arrived";
  return j.late > 0 ? `Arrived ${j.late} min late` : "Arrived on time";
}

const claimText = (j: Journey) =>
  `${day(j.departs)}, ${hhmm(j.departs)} ${stationName(j.from)} to ${stationName(j.to)}, ` +
  `${j.operatorName}. ${outcome(j)}${j.due ? `, due ${hhmm(j.due)}` : ""}.`;

function Claim({ trip, onClaimed }: { trip: Journey; onClaimed: () => void }) {
  const [said, setSaid] = useState("");
  const url = operators.find((o) => o.code === trip.operatorCode)?.claimUrl;
  return (
    <div className="notice !mx-0">
      <b>You may be able to claim</b>
      {trip.outcome === "cancelled"
        ? `It depends on how late you got there: ${trip.operatorName} pays from ${claimFrom(trip.operatorCode)} minutes.`
        : `${trip.operatorName} pays from ${claimFrom(trip.operatorCode)} minutes late.`}{" "}
      Claims usually close 28 days after travel, so by {day(`${claimBy(trip)}T12:00:00Z`)}.
      <div className="links">
        {url ? (
          <a className="text-button" href={url} target="_blank" rel="noreferrer">
            Open claim page
          </a>
        ) : (
          <span>Search for “{trip.operatorName} Delay Repay” to claim.</span>
        )}
        <button type="button" className="text-button"
          onClick={async () => setSaid(await share(claimText(trip)))}>
          Share details
        </button>
        <button type="button" className="text-button" onClick={onClaimed}>Mark as claimed</button>
      </div>
      {said && <p role="status">{said}</p>}
    </div>
  );
}

export default function Trips() {
  const [trips, setTrips] = useState<Journey[] | null>(null);

  const update = (next: Journey[]) => {
    setTrips(next);
    saveJourneys(next);
  };

  useEffect(() => {
    let gone = false;
    const settleAll = async () => {
      let list = loadJourneys();
      setTrips(list);
      // One at a time, and only a few, to stay within the feed's request limits.
      for (const trip of list.filter((j) => needsOutcome(j, Date.now())).slice(0, 4)) {
        try {
          const res = await fetch(`/api/live/train?id=${encodeURIComponent(trip.id)}`);
          if (!res.ok && res.status !== 404) continue;
          const settled = settle(trip, res.ok ? await res.json() : null, Date.now());
          if (gone) return;
          list = loadJourneys().map((j) => (j.id === trip.id ? settled : j));
          update(list);
        } catch {
          return; // Offline: try again next time.
        }
      }
    };
    settleAll();
    return () => {
      gone = true;
    };
  }, []);

  const change = (id: string, edit: (j: Journey) => Journey | null) =>
    update(loadJourneys().flatMap((j) => (j.id === id ? (edit(j) ?? []) : j)));

  const summary = stats(trips ?? []);
  return (
    <main>
      <header className="front">
        <div className="front-top"><Link href="/">Back to trains</Link></div>
        <div className="journey">
          <h1>My trips</h1>
          {summary.trips > 0 && (
            <p>
              {summary.trips} {summary.trips === 1 ? "trip" : "trips"}, {summary.minutesLost} min
              lost to delays, {summary.streak} on time in a row
            </p>
          )}
        </div>
      </header>
      <div className="padded">
        {summary.badges.length > 0 && (
          <ul className="badges" aria-label="Badges">
            {summary.badges.map((b) => <li key={b}>{b}</li>)}
          </ul>
        )}
        {trips?.length === 0 && (
          <p className="where">
            Open a train and tap “I&apos;m on this train”. Your trips and any Delay Repay you could
            claim will show here.
          </p>
        )}
        <ul className="rows">
          {trips?.map((trip) => (
            <li key={trip.id} className="trip">
              <h3>{day(trip.departs)}, {hhmm(trip.departs)} to {stationName(trip.to)}</h3>
              <p className={canClaim(trip) ? "late" : undefined}>{outcome(trip)}</p>
              {trip.claimed && <p className="status">Claimed</p>}
              {canClaim(trip) && !trip.claimed && (
                <Claim trip={trip}
                  onClaimed={() => change(trip.id, (j) => ({ ...j, claimed: true }))} />
              )}
              <button type="button" className="text-button muted"
                onClick={() => change(trip.id, () => null)}>
                Remove trip
              </button>
            </li>
          ))}
        </ul>
        {trips && trips.length > 0 && (
          <p className="muted">Trips are saved on this phone only.</p>
        )}
      </div>
    </main>
  );
}
