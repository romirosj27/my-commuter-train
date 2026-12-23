import { BsTrainFrontFill } from "react-icons/bs";

/** The trip as a line between two times, with the train on it. */
export function Line({ from, to, leaves, arrives, middle, done = 0 }: {
  from: string;
  to: string;
  leaves: string;
  arrives: string;
  middle?: string | null;
  /** How far along the train is, 0 to 1. */
  done?: number;
}) {
  return (
    <span className="line">
      <span className="line-end"><b>{leaves}</b>{from}</span>
      <span className="line-track">
        <span className="line-rail" aria-hidden>
          <span className="line-done" style={{ transform: `scaleX(${done})` }} />
          <span className="line-train" style={{ left: `${done * 100}%` }}><BsTrainFrontFill /></span>
        </span>
        {middle && <span className="line-middle">{middle}</span>}
      </span>
      <span className="line-end"><b>{arrives}</b>{to}</span>
    </span>
  );
}
