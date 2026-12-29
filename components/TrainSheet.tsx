"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { BsChatDots, BsShare } from "react-icons/bs";
import { saveJourney } from "@/lib/journeys";
import { best, duration, hhmm, lateBy } from "@/lib/live/format";
import { runs } from "@/lib/live/planb";
import { whereIsIt } from "@/lib/live/progress";
import type { Train, TrainDetail } from "@/lib/live/types";
import { cathedralSide, glareSide } from "@/lib/seat";
import { readStand, saveStand, STAND } from "@/lib/stand";
import { stationName } from "@/lib/stations";
import { Line } from "./Line";
import { Notice } from "./Notice";
import { Sheet } from "./Sheet";
import { journeyPath, runningText, share } from "./share";
import { Stops } from "./Stops";
import { useLive } from "./useLive";
import { Why } from "./Why";

function seatTips(train: Train, from: string, to: string): string[] {
  const tips: string[] = [];
  const leaves = Date.parse(best(train.departure) ?? "");
  const arrives = Date.parse(best(train.arrival) ?? "") || leaves + 1_800_000;
  const middle = (leaves + arrives) / 2;
  const glare = glareSide(from, to, middle);
  const view = cathedralSide(from, to);
  if (glare) tips.push(`Any low sun will be on the ${glare}.`);
  if (view) tips.push(`Durham Cathedral is on the ${view}.`);
  return tips;
}

export function TrainSheet({ train, from, to, onClose }: {
  train: Train;
  from: string;
  to: string;
  onClose: () => void;
}) {
  const router = useRouter();
  const [stand, setStand] = useState(() => readStand(from, to, train.operatorCode) ?? "");
  const [said, setSaid] = useState("");
  const { data, error } = useLive<TrainDetail>(
    `/api/live/train?id=${encodeURIComponent(train.id)}`,
    120_000,
  );
  const reason = data?.reason ?? train.reason;
  const late = Math.max(lateBy(train.departure) ?? 0, lateBy(train.arrival) ?? 0);
  const tips = seatTips(train, from, to);
  const text = runningText(from, to, train.departure, train.arrival);

  const track = () => {
    saveJourney({
      id: train.id, from, to,
      operatorCode: train.operatorCode,
      operatorName: train.operatorName,
      departs: train.departure.planned ?? new Date().toISOString(),
      due: train.arrival?.planned ?? null,
      outcome: runs(train) ? "pending" : "cancelled",
      late: null,
      claimed: false,
    });
    router.push(runs(train) ? journeyPath(train.id, from, to) : "/trips");
  };

  return (
    <Sheet title={`${hhmm(train.departure.planned)} to ${train.terminus}`} onClose={onClose}>
      <p className="muted">
        {train.operatorName}
        {train.headcode && `, train ${train.headcode}`}
        {train.carriages && `, ${train.carriages} carriages`}
      </p>
      {runs(train) && train.arrival && (
        <Line
          from={stationName(from)}
          to={stationName(to)}
          leaves={hhmm(best(train.departure))}
          arrives={hhmm(best(train.arrival))}
          middle={duration(best(train.departure), best(train.arrival))}
        />
      )}
      {reason && <Notice bad={!runs(train)}>{reason}</Notice>}
      {runs(train) && late >= 3 && <Why id={train.id} />}

      <div className="actions">
        <button type="button" className="primary" onClick={track}>
          {runs(train) ? "I'm on this train" : "I planned to catch this"}
        </button>
        {runs(train) && (
          <div className="pair">
            <button type="button" className="secondary"
              onClick={async () => setSaid(await share(text, journeyPath(train.id, from, to, true)))}>
              <BsShare aria-hidden /> Share live
            </button>
            <button type="button" className="secondary"
              onClick={async () => setSaid(await share(text))}>
              <BsChatDots aria-hidden /> Send time
            </button>
          </div>
        )}
      </div>
      {said && <p className="muted" role="status">{said}</p>}

      {(error || data?.stale) && (
        <Notice>
          {error?.message ?? "The live feed isn't answering."}
          {data && ` Showing ${hhmm(data.fetchedAt)} information.`}
        </Notice>
      )}
      {!data && !error && <p className="muted" role="status">Loading stops…</p>}
      {data && <h3 className="where" aria-live="polite">{whereIsIt(data.stops)}</h3>}
      <Stops stops={data?.stops ?? []} from={from} to={to} />

      {tips.length > 0 && (
        <div className="tips">
          <h3>Where to sit, facing forwards</h3>
          {tips.map((tip) => <p key={tip}>{tip}</p>)}
        </div>
      )}
      <label className="field">
        <span>Best place to stand for {stationName(to)}</span>
        <select
          value={stand}
          onChange={(e) => {
            setStand(e.target.value);
            saveStand(from, to, train.operatorCode, e.target.value);
          }}
        >
          <option value="">Not set</option>
          {Object.entries(STAND).map(([value, name]) => (
            <option key={value} value={value}>Towards {name}</option>
          ))}
        </select>
      </label>
    </Sheet>
  );
}
