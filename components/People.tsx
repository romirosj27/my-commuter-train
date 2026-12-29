"use client";

import { useEffect, useState } from "react";
import { accountFetch } from "./session";

interface List {
  most: number;
  people: { email: string; joined: boolean }[];
}

/** The owner's invite list. */
export function People() {
  const [list, setList] = useState<List | null>(null);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  useEffect(() => {
    accountFetch<List>("/api/people").then(setList, (e: Error) => setProblem(e.message));
  }, []);

  const change = async (method: "POST" | "DELETE", who: string) => {
    setBusy(true);
    setProblem("");
    try {
      setList(await accountFetch<List>("/api/people", { method, body: JSON.stringify({ email: who }) }));
      if (method === "POST") setEmail("");
    } catch (error) {
      setProblem((error as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-labelledby="people">
      <h2 id="people">People you&apos;ve invited</h2>
      <p>
        Only you and the people here can sign in. Everyone shares your train data allowance, so
        there&apos;s room for {list?.most ?? "a few"}.
      </p>
      <ul className="rows">
        {list?.people.map((p) => (
          <li key={p.email} className="watch">
            <span className="email">
              {p.email}
              <small>{p.joined ? "Joined" : "Hasn't signed in yet"}</small>
            </span>
            <button type="button" className="text-button" disabled={busy} aria-label={`Remove ${p.email}`}
              onClick={() => {
                if (!p.joined || confirm(`Remove ${p.email}? This deletes their account, alerts and backed-up trips.`)) {
                  change("DELETE", p.email);
                }
              }}>
              Remove
            </button>
          </li>
        ))}
      </ul>
      {list && list.people.length < list.most && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            change("POST", email);
          }}
        >
          <label className="field">
            <span>Their Google account&apos;s email address</span>
            <input type="email" autoComplete="off" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <button type="submit" className="secondary" disabled={busy}>Invite</button>
          <p className="muted">They aren&apos;t sent anything, so give them the app&apos;s address yourself.</p>
        </form>
      )}
      {problem && <p className="field-error" role="alert">{problem}</p>}
    </section>
  );
}
