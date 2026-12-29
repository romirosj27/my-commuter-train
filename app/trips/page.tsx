"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Nav } from "@/components/Nav";
import { Notice } from "@/components/Notice";
import { readAccount, readBackedUp, SYNCED } from "@/components/session";
import { share } from "@/components/share";
import {
  canClaim, claimBy, type Journey, loadJourneys, needsOutcome, removeJourney, saveJourney,
  settle, stats,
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
    <Notice title="You may be able to claim">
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
    </Notice>
  );
}

export default function Trips() {
  const [trips, setTrips] = useState<Journey[] | null>(null);

  const [backedUp, setBackedUp] = useState<number | null>(null);
  const [signedIn, setSignedIn] = useState(false);
  const show = () => {
    setTrips(loadJourneys());
    setBackedUp(readBackedUp());
    setSignedIn(Boolean(readAccount()));
  };

  useEffect(() => {
    window.addEventListener(SYNCED, show);
    return () => window.removeEventListener(SYNCED, show);
  }, []);

  useEffect(() => {
    let gone = false;
    const settleAll = async () => {
      const list = loadJourneys();
      show();
      // One at a time, and only a few, to stay within the feed's request limits.
      for (const trip of list.filter((j) => needsOutcome(j, Date.now())).slice(0, 4)) {
        try {
          const res = await fetch(`/api/live/train?id=${encodeURIComponent(trip.id)}`);
          if (!res.ok && res.status !== 404) continue;
          const settled = settle(trip, res.ok ? await res.json() : null, Date.now());
          if (gone) return;
          // Only if it's still there: it may have been removed while waiting.
          if (settled !== trip && loadJourneys().some((j) => j.id === trip.id)) saveJourney(settled);
          show();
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

  const change = (id: string, edit: Partial<Journey>) => {
    const trip = loadJourneys().find((j) => j.id === id);
    if (trip) saveJourney({ ...trip, ...edit });
    show();
  };
  const remove = (id: string) => {
    removeJourney(id);
    show();
  };

  const summary = stats(trips ?? []);
  return (
    <>
    <main>
      <header className="front">
        <div className="journey">
          <h1>My trips</h1>
          {summary.trips > 0 && (
            <dl className="totals">
              <div><dt>{summary.trips === 1 ? "Trip" : "Trips"}</dt><dd>{summary.trips}</dd></div>
              <div><dt>Minutes lost</dt><dd>{summary.minutesLost}</dd></div>
              <div><dt>On time in a row</dt><dd>{summary.streak}</dd></div>
            </dl>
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
          <div className="empty">
            <h2>No trips yet</h2>
            <p>
              Open a train and tap “I&apos;m on this train”. We&apos;ll keep track of delays and
              tell you when you could claim money back.
            </p>
            <Link href="/" className="primary">See trains</Link>
          </div>
        )}
        <ul className="rows">
          {trips?.map((trip) => (
            <li key={trip.id} className="trip">
              <h3>{day(trip.departs)}, {hhmm(trip.departs)} to {stationName(trip.to)}</h3>
              <p className={canClaim(trip) ? "late" : undefined}>{outcome(trip)}</p>
              {trip.claimed && (
                <>
                  <p className="status">Claimed</p>
                  <label className="refund">
                    Paid back £
                    <input type="number" inputMode="decimal" min="0" step="0.01"
                      defaultValue={trip.refund}
                      onBlur={(e) => {
                        const refund = Math.max(0, Number(e.target.value)) || undefined;
                        if (refund !== trip.refund) change(trip.id, { refund });
                      }} />
                  </label>
                </>
              )}
              {canClaim(trip) && !trip.claimed && (
                <Claim trip={trip}
                  onClaimed={() => change(trip.id, { claimed: true })} />
              )}
              <button type="button" className="text-button muted"
                onClick={() => remove(trip.id)}>
                Remove trip
              </button>
            </li>
          ))}
        </ul>
        {trips && (
          <p className="muted">
            {backedUp
              ? `Backed up ${day(new Date(backedUp).toISOString())} at ${hhmm(new Date(backedUp).toISOString())}.`
              : signedIn
                ? "Not backed up yet. It will try again when you have signal."
                : trips.length > 0 && "Trips are saved on this phone only. "}
            {!signedIn && (
              <Link href="/commute#account" className="text-button">
                {trips.length > 0 ? "Sign in to back them up" : "Sign in to restore your trips"}
              </Link>
            )}
          </p>
        )}
      </div>
    </main>
    <Nav />
    </>
  );
}
