"use client";

import { useState } from "react";
import { operators, stations, type Option } from "@/lib/stations";
import type { Route } from "@/lib/route";
import { Sheet } from "./Sheet";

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
  const same = draft.home === draft.work;

  return (
    <Sheet title="Your route" onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!same) onSave(draft);
        }}
      >
        <Picker label="Home station" value={draft.home} options={stations}
          onChange={(home) => setDraft({ ...draft, home })} />
        <Picker label="Work station" value={draft.work} options={stations}
          onChange={(work) => setDraft({ ...draft, work })} />
        <Picker label="Train company" value={draft.operator}
          options={[{ code: "", name: "Any company" }, ...operators]}
          onChange={(operator) => setDraft({ ...draft, operator })} />
        <label className="check">
          <input type="checkbox" checked={draft.auto}
            onChange={(e) => setDraft({ ...draft, auto: e.target.checked })} />
          Show trains home from midday
        </label>
        {same && <p className="field-error" role="alert">Choose two different stations.</p>}
        <button type="submit" className="primary" disabled={same}>Save route</button>
      </form>
    </Sheet>
  );
}
