"use client";

import { useEffect, useState } from "react";
import type { Route } from "@/lib/route";
import { AlertTrains } from "./AlertTrains";
import { lock, readOwner, SYNCED, unlock } from "./owner";
import { PhoneAlerts } from "./PhoneAlerts";

function Unlock() {
  const [secret, setSecret] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setProblem("");
        try {
          // Restored settings are read when a page opens, so open it afresh.
          if (await unlock(secret.trim())) location.reload();
        } catch (error) {
          setProblem((error as Error).message);
          setBusy(false);
        }
      }}
    >
      <p>
        Unlock this phone to choose your alert trains, get notifications, and back up your trips to
        your own database.
      </p>
      <label className="field">
        <span>Your CRON_SECRET, to prove it&apos;s your app</span>
        <input type="password" autoComplete="off" required value={secret}
          onChange={(e) => setSecret(e.target.value)} />
      </label>
      <button type="submit" className="primary" disabled={busy}>{busy ? "Unlocking…" : "Unlock"}</button>
      {problem && <p className="field-error" role="alert">{problem}</p>}
    </form>
  );
}

/** Everything that belongs to the app's owner rather than to anyone who opens it. */
export function Owner({ route }: { route: Route }) {
  const [open, setOpen] = useState<boolean | null>(null);
  useEffect(() => {
    const look = () => setOpen(Boolean(readOwner()));
    look();
    window.addEventListener(SYNCED, look);
    return () => window.removeEventListener(SYNCED, look);
  }, []);
  if (open === null) return null;
  return (
    <>
      <section aria-labelledby="alerts">
        <h2 id="alerts">Train alerts</h2>
        {open ? <AlertTrains route={route} /> : <Unlock />}
      </section>
      <PhoneAlerts unlocked={open} />
      {open && (
        <button type="button" className="text-button muted" onClick={lock}>Lock this phone</button>
      )}
    </>
  );
}
