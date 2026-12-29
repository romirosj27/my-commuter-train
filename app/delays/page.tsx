"use client";

import { useState } from "react";
import { Disruption } from "@/components/Disruption";
import { Nav } from "@/components/Nav";
import { Notice } from "@/components/Notice";
import { useLive } from "@/components/useLive";
import { countAt, levelOf } from "@/lib/delays/tally";
import { duration, hhmm } from "@/lib/live/format";
import type { Delay, DisruptionMap, WorstDelays } from "@/lib/live/types";

const lateText = (late: number) => duration(new Date(0).toISOString(), new Date(late * 60_000).toISOString());

const HAPPENED = { arrived: "Reached", left: "Left", expected: "Expected at" } as const;

function Details({ delay }: { delay: Delay }) {
  return (
    <>
      <span>{delay.from ? `${delay.from} to ${delay.to}` : `Train to ${delay.to}`}</span>
      <small>{delay.operatorName}</small>
      <small>
        {HAPPENED[delay.stage]} {delay.at} at {hhmm(delay.live)}, due {hhmm(delay.planned)}
      </small>
      {delay.reason && <small>{delay.reason}</small>}
    </>
  );
}

/** The worst delayed train in each region. */
function Regions({ data }: { data: WorstDelays }) {
  return (
    <section aria-labelledby="regions">
      <h2 id="regions">By region</h2>
      <ul className="rows">
        {data.regions.map(({ region, worst, checkedAt }) => (
          <li key={region} className="row">
            <div className="row-main">
              <h3>{region}</h3>
              {worst ? <Details delay={worst} /> : (
                <small>{checkedAt ? "No delays of 5 minutes or more" : "Still checking"}</small>
              )}
              {checkedAt && <small>Checked at {hhmm(checkedAt)}</small>}
            </div>
            {worst && (
              <b className="region-late">
                {worst.late}<small>min late</small>
              </b>
            )}
          </li>
        ))}
      </ul>
      <p className="muted">
        Passenger trains only, since 2am. This watches two busy stations in each region, and four
        in London, so a worse delay elsewhere can be missed. Cancelled trains aren&apos;t counted.
      </p>
    </section>
  );
}

function summary(data: DisruptionMap): string {
  const levels = data.stations.map((s) => levelOf(countAt(s, null, Date.now())));
  const count = (level: string) => levels.filter((l) => l === level).length;
  if (!data.checked) return "Checking the first stations…";
  if (count("bad")) return `${count("bad")} of ${data.checked} stations badly disrupted`;
  if (count("some")) return `Some disruption at ${count("some")} of ${data.checked} stations`;
  return count("good") ? "Running well at the stations checked" : "Hardly any trains running yet";
}

const VIEWS = [["map", "Map"], ["trains", "Worst trains"]] as const;

export default function Delays() {
  const [view, setView] = useState<"map" | "trains">("map");
  const map = useLive<DisruptionMap>(view === "map" ? "/api/live/map" : null, 30_000);
  const trains = useLive<WorstDelays>(view === "trains" ? "/api/live/worst" : null, 30_000);
  const { data, error } = view === "map" ? map : trains;
  const top = trains.data?.regions[0]?.worst;
  const total = map.data?.stations.length ?? trains.data?.stations ?? 0;
  const filling = data && data.checked < total;
  const waiting = error ? "Delays can't be loaded." : "Loading…";
  return (
    <>
      <main>
        <header className="front">
          <div className="journey">
            <h1>{view === "map" ? "Disruption map" : "Worst delays today"}</h1>
            {view === "map" ? (
              <p role="status">{map.data ? summary(map.data) : waiting}</p>
            ) : top ? (
              <>
                <p className="worst-late">{lateText(top.late)} late</p>
                <div className="next-more"><Details delay={top} /></div>
              </>
            ) : (
              <p role="status">
                {!trains.data ? waiting : filling ? "None found so far." : "No delays of 5 minutes or more."}
              </p>
            )}
          </div>
        </header>
        <div className="padded">
          <div className="views" role="group" aria-label="View">
            {VIEWS.map(([key, name]) => (
              <button key={key} type="button" aria-pressed={view === key} onClick={() => setView(key)}>{name}</button>
            ))}
          </div>
          {error && <Notice bad>{error.message}{data && " This may be out of date."}</Notice>}
          {filling && (
            <Notice>
              Checked {data.checked} of {total} stations so far today. This can take a few minutes, so
              keep the page open.
            </Notice>
          )}
          {view === "map" && map.data && <Disruption data={map.data} />}
          {view === "trains" && trains.data && <Regions data={trains.data} />}
        </div>
      </main>
      <Nav />
    </>
  );
}
