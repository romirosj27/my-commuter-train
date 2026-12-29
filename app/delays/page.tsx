"use client";

import { Nav } from "@/components/Nav";
import { Notice } from "@/components/Notice";
import { useLive } from "@/components/useLive";
import { duration, hhmm } from "@/lib/live/format";
import type { Delay, WorstDelays } from "@/lib/live/types";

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

export default function Delays() {
  const { data, error } = useLive<WorstDelays>("/api/live/worst", 30_000);
  const top = data?.regions[0]?.worst;
  const filling = data && data.checked < data.stations;
  return (
    <>
      <main>
        <header className="front">
          <div className="journey">
            <h1>Worst delays today</h1>
            {top ? (
              <>
                <p className="worst-late">{lateText(top.late)} late</p>
                <div className="next-more"><Details delay={top} /></div>
              </>
            ) : (
              <p role="status">
                {!data ? (error ? "Delays can't be loaded." : "Loading…") : filling ? "None found so far." : "No delays of 5 minutes or more."}
              </p>
            )}
          </div>
        </header>
        <div className="padded">
          {error && <Notice bad>{error.message}{data && " These may be out of date."}</Notice>}
          {filling && (
            <Notice>
              Checked {data.checked} of {data.stations} stations so far today. This can take a few
              minutes, so keep the page open.
            </Notice>
          )}
          {data && (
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
          )}
        </div>
      </main>
      <Nav />
    </>
  );
}
