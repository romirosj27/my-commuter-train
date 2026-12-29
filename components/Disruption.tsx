"use client";

import { useEffect, useState } from "react";
import { BsPauseFill, BsPlayFill } from "react-icons/bs";
import { BritainMap, LevelIcon, LEVELS } from "@/components/BritainMap";
import { Notice } from "@/components/Notice";
import { Sheet } from "@/components/Sheet";
import { useLive } from "@/components/useLive";
import { countAt, hourOf, levelOf } from "@/lib/delays/tally";
import { hhmm } from "@/lib/live/format";
import type { DisruptionMap, HourCount, Level, StationDetail, StationOnMap } from "@/lib/live/types";

/** Few trains run before this, so the slider starts here. */
const FIRST_HOUR = 5;

const clock = (hour: number) => `${String(hour % 24).padStart(2, "0")}:00`;

function describe(s: StationOnMap, hour: number | null, c: HourCount | null): string {
  if (!s.checkedAt) return "Not checked yet";
  if (!c) {
    const missing = hour === null || hourOf(Date.parse(s.checkedAt)) < hour;
    return missing ? "Not checked recently" : "No trains";
  }
  if (!c.trains) return "No trains";
  const parts = [c.late && `${c.late} late`, c.cancelled && `${c.cancelled} cancelled`].filter(Boolean);
  const trains = c.trains === 1 ? "1 train" : `${c.trains} trains`;
  return parts.length ? `${trains}: ${parts.join(", ")}` : `${trains}, none badly late`;
}

function Station({ code, name, hour, onClose }: { code: string; name: string; hour: number | null; onClose: () => void }) {
  const { data, error } = useLive<StationDetail>(`/api/live/map?station=${code}`);
  // The hour chosen on the slider, or the whole day.
  const trains = (data?.trains ?? [])
    .filter((t) => hour === null || hourOf(Date.parse(t.planned)) === hour)
    .sort((a, b) => b.planned.localeCompare(a.planned));
  const count = data && countAt(data, hour, Date.now());
  return (
    <Sheet title={name} onClose={onClose}>
      {error && <Notice bad>{error.message}</Notice>}
      {!data && !error && <p className="muted" role="status">Checking {name}…</p>}
      {data && (
        <div className="detail">
          <p className="why">
            <LevelIcon level={levelOf(count)} />
            <span>
              <b>{hour === null ? "Last hour" : `${clock(hour)} to ${clock(hour + 1)}`}</b>
              <br />
              {describe(data, hour, count)}
            </span>
          </p>
          {data.checkedAt && <p className="muted">Checked at {hhmm(data.checkedAt)}</p>}
          {data.cause && <Notice title="Most common reason today">{data.cause}</Notice>}
          {data.checkedAt && (
            <>
              <h3 className="where">{hour === null ? "Most disrupted today" : "Most disrupted"}</h3>
              {trains.length ? (
                <ul className="rows">
                  {trains.map((t) => (
                    <li key={t.id} className={`row ${t.late === null ? "cancelled" : ""}`}>
                      <span className="row-time">{hhmm(t.planned)}</span>
                      <div className="row-main">
                        <span>{t.from ? `${t.from} to ${t.to}` : `Train to ${t.to}`}</span>
                        <small>{t.operatorName}</small>
                        <span className="late">{t.late === null ? "Cancelled" : `${t.late} min late`}</span>
                        {t.reason && t.reason !== data.cause && <small>{t.reason}</small>}
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="muted">No trains 5 minutes late or more, and none cancelled.</p>
              )}
            </>
          )}
        </div>
      )}
    </Sheet>
  );
}

const WORST_FIRST: Level[] = ["bad", "some", "good", "none"];

export function Disruption({ data }: { data: DisruptionMap }) {
  // How far back the slider is: null is now.
  const [hour, setHour] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => setNow(Date.now()), [data]);

  // The day's own last hour, in case what's saved on the phone is from an earlier day.
  const thisHour = hourOf(now);
  const current = thisHour + 1; // One step past this hour, which stands for "latest".

  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => {
      const next = (hour ?? FIRST_HOUR - 1) + 1;
      if (next >= current) setPlaying(false);
      setHour(next >= current ? null : next);
    }, 900);
    return () => clearTimeout(timer);
  }, [playing, hour, current]);

  const stations = data.stations.map((s) => {
    const count = countAt(s, hour, now);
    return { ...s, level: levelOf(count), note: describe(s, hour, count) };
  });
  const listed = [...stations].sort((a, b) => WORST_FIRST.indexOf(a.level) - WORST_FIRST.indexOf(b.level));
  const chosen = stations.find((s) => s.code === picked);
  const when = hour === null ? "Latest" : `${clock(hour)} to ${clock(hour + 1)}`;

  return (
    <>
      {thisHour >= FIRST_HOUR && (
        <div className="scrub">
          <button
            type="button"
            className="round"
            aria-label={playing ? "Pause" : "Play the day so far"}
            onClick={() => {
              if (!playing) setHour(FIRST_HOUR);
              setPlaying(!playing);
            }}
          >
            {playing ? <BsPauseFill aria-hidden /> : <BsPlayFill aria-hidden />}
          </button>
          <label>
            {when}
            <input
              type="range"
              min={FIRST_HOUR}
              max={current}
              value={hour ?? current}
              aria-valuetext={when}
              onChange={(e) => {
                const value = Number(e.target.value);
                setPlaying(false);
                setHour(value >= current ? null : value);
              }}
            />
          </label>
        </div>
      )}
      <BritainMap markers={stations} onPick={setPicked} />
      <ul className="key" aria-label="Key">
        {WORST_FIRST.map((level) => (
          <li key={level}><LevelIcon level={level} />{LEVELS[level]}</li>
        ))}
      </ul>
      <section aria-labelledby="stations">
        <h2 id="stations">Stations, {when === "Latest" ? "latest" : when}</h2>
        <ul className="rows">
          {listed.map((s) => (
            <li key={s.code}>
              <button type="button" className="row" onClick={() => setPicked(s.code)}>
                <LevelIcon level={s.level} />
                <span className="row-main">
                  <b>{s.name}</b>
                  <small>{s.note}{hour === null && s.checkedAt && `, checked at ${hhmm(s.checkedAt)}`}</small>
                </span>
              </button>
            </li>
          ))}
        </ul>
        <p className="muted">
          &ldquo;Latest&rdquo; covers the hour before each station was last checked. Tap a station to
          bring it up to date. Late means 5 minutes or more. &ldquo;Some disruption&rdquo; is at least 1
          in 5 passenger trains late or cancelled, and &ldquo;badly disrupted&rdquo; at least 2 in 5.
        </p>
      </section>
      {chosen && <Station code={chosen.code} name={chosen.name} hour={hour} onClose={() => setPicked(null)} />}
    </>
  );
}
