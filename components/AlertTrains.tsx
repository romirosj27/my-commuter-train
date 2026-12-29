"use client";

import { useEffect, useState } from "react";
import { type AlertPlan, daysText, isPaused, WEEKDAYS } from "@/lib/alerts/plan";
import { DAY_NAMES } from "@/lib/history/odds";
import { addDays, londonDate } from "@/lib/live/clock";
import type { Route } from "@/lib/route";
import { stationName } from "@/lib/stations";
import { accountFetch } from "./session";

interface Time {
  time: string;
  operatorCode: string;
  operatorName: string;
}

function AddTrain({ route, onAdd, onCancel, busy }: {
  route: Route;
  onAdd: (train: AlertPlan["trains"][number]) => void;
  onCancel: () => void;
  busy: boolean;
}) {
  const [homeward, setHomeward] = useState(false);
  const [days, setDays] = useState(WEEKDAYS);
  const [time, setTime] = useState("");
  const [times, setTimes] = useState<Time[] | null>(null);
  const [typing, setTyping] = useState(false);
  const [from, to] = homeward ? [route.work, route.home] : [route.home, route.work];
  const day = days[0] ?? 1;

  useEffect(() => {
    let gone = false;
    setTimes(null);
    setTime("");
    accountFetch<{ trains: Time[] }>(`/api/alerts/times?from=${from}&to=${to}&day=${day}`)
      .then((r) => r.trains, () => [])
      .then((found) => {
        if (gone) return;
        setTimes(found);
        if (!found.length) setTyping(true); // A holiday, or the feed is busy.
      });
    return () => {
      gone = true;
    };
  }, [from, to, day]);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onAdd({ from, to, time, days });
      }}
    >
      <label className="field">
        <span>Journey</span>
        <select value={homeward ? "back" : "out"} onChange={(e) => setHomeward(e.target.value === "back")}>
          <option value="out">{stationName(route.home)} to {stationName(route.work)}</option>
          <option value="back">{stationName(route.work)} to {stationName(route.home)}</option>
        </select>
      </label>
      <fieldset className="day-picker">
        <legend>Days</legend>
        {WEEKDAYS.map((d) => (
          <label key={d}>
            <input type="checkbox" checked={days.includes(d)}
              onChange={(e) =>
                setDays(WEEKDAYS.filter((x) => (x === d ? e.target.checked : days.includes(x))))
              } />
            <span><span aria-hidden>{DAY_NAMES[d].slice(0, 3)}</span><span className="sr-only">{DAY_NAMES[d]}</span></span>
          </label>
        ))}
      </fieldset>
      <label className="field">
        <span>{typing ? "Timetabled departure, UK time" : "Train"}</span>
        {typing ? (
          <input type="time" required value={time} onChange={(e) => setTime(e.target.value)} />
        ) : (
          <select required value={time} onChange={(e) => setTime(e.target.value)} disabled={!times}>
            <option value="">{times ? "Choose a train" : "Loading the timetable…"}</option>
            {times?.map((t) => (
              <option key={`${t.time} ${t.operatorCode}`} value={t.time}>{t.time} {t.operatorName}</option>
            ))}
          </select>
        )}
      </label>
      {!typing && (
        <button type="button" className="text-button" onClick={() => setTyping(true)}>
          Type a time instead
        </button>
      )}
      <button type="submit" className="primary" disabled={busy || !days.length || !time}>Add train</button>
      <button type="button" className="text-button" onClick={onCancel}>Cancel</button>
    </form>
  );
}

const longDate = (date: string) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });

/** Which trains get alerts. Changes are saved as they're made. */
export function AlertTrains({ route }: { route: Route }) {
  const [plan, setPlan] = useState<AlertPlan | null>(null);
  const [adding, setAdding] = useState(false);
  const [backOn, setBackOn] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  useEffect(() => {
    accountFetch<AlertPlan>("/api/alerts/settings").then(setPlan, (e: Error) => setProblem(e.message));
  }, []);

  const save = async (next: AlertPlan) => {
    setBusy(true);
    setProblem("");
    try {
      setPlan(await accountFetch<AlertPlan>("/api/alerts/settings", { method: "PUT", body: JSON.stringify(next) }));
      setAdding(false);
      setBackOn("");
    } catch (error) {
      setProblem((error as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const oops = problem && <p className="field-error" role="alert">{problem}</p>;
  if (!plan) return oops || <p role="status">Loading your trains…</p>;
  const paused = isPaused(plan, Date.now());
  return (
    <>
      {plan.trains.length === 0 && <p>No trains chosen, so there are no alerts.</p>}
      <ul className="rows">
        {plan.trains.map((t) => (
          <li key={`${t.from}-${t.to} ${t.time}`} className="watch">
            <span>
              <b>{t.time}</b> {stationName(t.from)} to {stationName(t.to)}
              <small>{daysText(t.days)}</small>
            </span>
            <button type="button" className="text-button" disabled={busy}
              aria-label={`Remove the ${t.time} ${stationName(t.from)} to ${stationName(t.to)}`}
              onClick={() => save({ ...plan, trains: plan.trains.filter((x) => x !== t) })}>
              Remove
            </button>
          </li>
        ))}
      </ul>
      {adding ? (
        <AddTrain route={route} busy={busy} onCancel={() => setAdding(false)}
          onAdd={(train) => save({ ...plan, trains: [...plan.trains, train] })} />
      ) : (
        <button type="button" className="secondary" onClick={() => setAdding(true)}>Add a train</button>
      )}

      {paused ? (
        <>
          <p className="pause"><b>Alerts are paused.</b> They start again on {longDate(plan.backOn!)}.</p>
          <button type="button" className="text-button" disabled={busy}
            onClick={() => save({ ...plan, backOn: null })}>
            Start alerts now
          </button>
        </>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save({ ...plan, backOn });
          }}
        >
          <label className="field">
            <span>Going away? Choose your first day back</span>
            <input type="date" required min={addDays(londonDate(Date.now()), 1)} value={backOn}
              onChange={(e) => setBackOn(e.target.value)} />
          </label>
          {backOn && (
            <button type="submit" className="secondary" disabled={busy}>Pause alerts until then</button>
          )}
        </form>
      )}
      {oops}
    </>
  );
}
