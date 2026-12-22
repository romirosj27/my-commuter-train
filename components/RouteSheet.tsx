"use client";

import { useState } from "react";
import { operators, stations, type Option } from "@/lib/stations";
import { Sheet } from "./Sheet";

export interface Route {
  from: string;
  to: string;
  /** Operator code, or "" for any operator. */
  operator: string;
}

function Picker({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: Option[];
  onChange: (code: string) => void;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => (
          <option key={o.code} value={o.code}>
            {o.name}
          </option>
        ))}
      </select>
    </label>
  );
}

export function RouteSheet({
  route,
  onSave,
  onClose,
}: {
  route: Route;
  onSave: (route: Route) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(route);
  const same = draft.from === draft.to;

  return (
    <Sheet title="Your route" onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!same) onSave(draft);
        }}
      >
        <Picker label="From" value={draft.from} options={stations}
          onChange={(from) => setDraft({ ...draft, from })} />
        <Picker label="To" value={draft.to} options={stations}
          onChange={(to) => setDraft({ ...draft, to })} />
        <Picker label="Train company" value={draft.operator}
          options={[{ code: "", name: "Any company" }, ...operators]}
          onChange={(operator) => setDraft({ ...draft, operator })} />
        {same && <p className="field-error" role="alert">Choose two different stations.</p>}
        <button type="submit" className="primary" disabled={same}>Save route</button>
      </form>
    </Sheet>
  );
}
