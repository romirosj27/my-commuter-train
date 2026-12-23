"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { addJourney } from "@/lib/journeys";
import { best, hhmm } from "@/lib/live/format";
import { runs } from "@/lib/live/planb";
import { whereIsIt } from "@/lib/live/progress";
import type { Train, TrainDetail } from "@/lib/live/types";
import { cathedralSide, glareSide } from "@/lib/seat";
import { readStand, saveStand, STAND } from "@/lib/stand";
import { stationName } from "@/lib/stations";
import { Sheet } from "./Sheet";
import { journeyPath, runningText, share } from "./share";
import { Stops } from "./Stops";
import { useLive } from "./useLive";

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
  );
  const reason = data?.reason ?? train.reason;
  const tips = seatTips(train, from, to);
  const text = runningText(from, to, train.departure, train.arrival);

  const track = () => {
    addJourney({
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
      {data && <p className="where" aria-live="polite">{whereIsIt(data.stops)}</p>}
      {reason && <p className="notice">{reason}</p>}

      <div className="actions">
        <button type="button" className="primary" onClick={track}>
          {runs(train) ? "I'm on this train" : "I planned to catch this"}
        </button>
        {runs(train) && (
          <>
            <button type="button" className="secondary"
              onClick={async () => setSaid(await share(text, journeyPath(train.id, from, to, true)))}>
              Share live journey
            </button>
            <button type="button" className="secondary"
              onClick={async () => setSaid(await share(text))}>
              Send arrival time
            </button>
          </>
        )}
      </div>
      {said && <p className="muted" role="status">{said}</p>}

      {tips.length > 0 && (
        <div className="tips">
          <h3 className="font-bold">Where to sit, facing forwards</h3>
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

      {(error || data?.stale) && (
        <p className="notice" role="status">
          {error?.message ?? "The live feed isn't answering."}
          {data && ` Showing ${hhmm(data.fetchedAt)} information.`}
        </p>
      )}
      {!data && !error && <p className="muted" role="status">Loading stops…</p>}
      <Stops stops={data?.stops ?? []} from={from} to={to} />
    </Sheet>
  );
}
