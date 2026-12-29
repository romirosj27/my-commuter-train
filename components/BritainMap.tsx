"use client";

import { useRef, useState, type PointerEvent } from "react";
import { BsArrowsAngleContract, BsDashLg, BsPlusLg } from "react-icons/bs";
import { LONDON, LONDON_BOX, MAP_HEIGHT, MAP_LEFT, MAP_WIDTH, OUTLINE, SPOTS } from "@/lib/delays/britain";
import type { Level } from "@/lib/live/types";

export const LEVELS: Record<Level, string> = {
  bad: "Badly disrupted",
  some: "Some disruption",
  good: "Running well",
  none: "No trains or not checked",
};

/** Each level has its own shape as well as its colour, so it can be told apart without colour. */
function Shape({ level }: { level: Level }) {
  const className = `shape level-${level}`;
  if (level === "bad") {
    return (
      <>
        <rect className={className} x={-11} y={-11} width={22} height={22} rx={3} transform="rotate(45)" />
        <path d="M0 -8V2M0 7V7.1" stroke="var(--ground)" strokeWidth={3.5} strokeLinecap="round" />
      </>
    );
  }
  if (level === "some") return <path className={className} d="M0 -11L11 8.5H-11Z" strokeLinejoin="round" />;
  return <circle className={className} r={level === "good" ? 8 : 5.5} />;
}

export const LevelIcon = ({ level }: { level: Level }) => (
  <svg className="level-icon" viewBox="-17 -17 34 34" aria-hidden><Shape level={level} /></svg>
);

interface View { x: number; y: number; zoom: number }
const WHOLE: View = { x: MAP_LEFT, y: 0, zoom: 1 };
const MOST = 5;
const STEP = 2.5;

const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n));

function fit({ x, y, zoom }: View): View {
  const z = clamp(zoom, 1, MOST);
  return {
    zoom: z,
    x: clamp(x, MAP_LEFT, MAP_LEFT + MAP_WIDTH - MAP_WIDTH / z),
    y: clamp(y, 0, MAP_HEIGHT - MAP_HEIGHT / z),
  };
}

/** Zooms by a factor, keeping the point under (fx, fy) still. Those are fractions of the map shown. */
function zoomBy(view: View, factor: number, fx = 0.5, fy = 0.5): View {
  const zoom = clamp(view.zoom * factor, 1, MOST);
  const shrink = 1 / view.zoom - 1 / zoom;
  return fit({ zoom, x: view.x + fx * MAP_WIDTH * shrink, y: view.y + fy * MAP_HEIGHT * shrink });
}

export interface Marker { code: string; name: string; level: Level; note: string }

export function BritainMap({ markers, onPick }: { markers: Marker[]; onPick: (code: string) => void }) {
  const [view, setView] = useState(WHOLE);
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const moved = useRef(0);
  const zoomed = view.zoom > 1.01;

  const down = (e: PointerEvent<SVGSVGElement>) => {
    if (!fingers.current.size) moved.current = 0;
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  const up = (e: PointerEvent<SVGSVGElement>) => fingers.current.delete(e.pointerId);

  const move = (e: PointerEvent<SVGSVGElement>) => {
    const was = fingers.current.get(e.pointerId);
    if (!was) return;
    const now = { x: e.clientX, y: e.clientY };
    const box = e.currentTarget.getBoundingClientRect();
    const [dx, dy] = [now.x - was.x, now.y - was.y];
    moved.current += Math.hypot(dx, dy);
    const other = [...fingers.current].find(([id]) => id !== e.pointerId)?.[1];
    fingers.current.set(e.pointerId, now);
    // Only once it's clearly a drag: capturing sooner would swallow taps on stations.
    if (moved.current > 8 && !e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    if (other) {
      const before = Math.hypot(was.x - other.x, was.y - other.y);
      const factor = Math.hypot(now.x - other.x, now.y - other.y) / Math.max(before, 1);
      const middle = [(now.x + other.x) / 2 - box.left, (now.y + other.y) / 2 - box.top];
      setView((v) => {
        const z = zoomBy(v, factor, middle[0] / box.width, middle[1] / box.height);
        // The middle moves half as far as the one finger that did.
        return fit({ ...z, x: z.x - (dx / 2 / box.width) * (MAP_WIDTH / z.zoom), y: z.y - (dy / 2 / box.height) * (MAP_HEIGHT / z.zoom) });
      });
    } else {
      setView((v) => fit({ ...v, x: v.x - (dx / box.width) * (MAP_WIDTH / v.zoom), y: v.y - (dy / box.height) * (MAP_HEIGHT / v.zoom) }));
    }
  };

  const pick = (code: string) => {
    if (moved.current <= 8) onPick(code);
  };
  // Marks and names stay the same size on screen however far in it is.
  const size = 1 / view.zoom;
  const named = view.zoom >= 2.4;
  // Worst last, so they're drawn on top.
  const order: Level[] = ["none", "good", "some", "bad"];
  const sorted = [...markers].sort((a, b) => order.indexOf(a.level) - order.indexOf(b.level));

  return (
    <div className="map">
      <svg
        className={`britain ${zoomed ? "zoomed" : ""}`}
        viewBox={`${view.x} ${view.y} ${MAP_WIDTH / view.zoom} ${MAP_HEIGHT / view.zoom}`}
        role="group"
        aria-label="Map of Great Britain. The same stations are listed below it."
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onPointerLeave={(e) => !e.currentTarget.hasPointerCapture(e.pointerId) && up(e)}
      >
        <path className="land" d={OUTLINE} />
        <rect className="london-box" {...LONDON_BOX} rx={8} />
        <text x={LONDON_BOX.x + 10} y={LONDON_BOX.y + 24} fontSize={17}>London</text>
        <circle cx={LONDON.x} cy={LONDON.y} r={4 * size} fill="none" stroke="var(--muted)" strokeWidth={2 * size} />
        {named && <text x={LONDON.x + 8 * size} y={LONDON.y + 5 * size} fontSize={16 * size}>London (see box)</text>}
        {sorted.map(({ code, name, level, note }) => {
          const spot = SPOTS[code];
          const boxed = spot.x > LONDON_BOX.x && spot.y < LONDON_BOX.y + LONDON_BOX.height;
          return (
            <g
              key={code}
              className="mark"
              role="button"
              tabIndex={0}
              aria-label={`${name}: ${LEVELS[level]}. ${note}`}
              transform={`translate(${spot.x} ${spot.y}) scale(${boxed ? 1 : size})`}
              onClick={() => pick(code)}
              onKeyDown={(e) => {
                if (e.key !== "Enter" && e.key !== " ") return;
                e.preventDefault();
                onPick(code);
              }}
            >
              <circle className="hit" r={20} />
              <Shape level={level} />
              {(named || boxed) && (
                <text x={spot.left ? -18 : 18} y={5} textAnchor={spot.left ? "end" : "start"} fontSize={16}>
                  {spot.town}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      <div className="zoom">
        <button type="button" className="round" aria-label="Zoom in" disabled={view.zoom >= MOST} onClick={() => setView((v) => zoomBy(v, STEP))}><BsPlusLg aria-hidden /></button>
        <button type="button" className="round" aria-label="Zoom out" disabled={!zoomed} onClick={() => setView((v) => zoomBy(v, 1 / STEP))}><BsDashLg aria-hidden /></button>
        {zoomed && <button type="button" className="round" aria-label="Show the whole map" onClick={() => setView(WHOLE)}><BsArrowsAngleContract aria-hidden /></button>}
      </div>
    </div>
  );
}
