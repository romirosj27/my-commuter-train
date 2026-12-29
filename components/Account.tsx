"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { FcGoogle } from "react-icons/fc";
import type { Route } from "@/lib/route";
import {
  type Account as Me, checkAccount, deleteAccount, readAccount, signIn, signOut, SYNCED,
} from "./session";
import { AlertTrains } from "./AlertTrains";
import { People } from "./People";
import { PhoneAlerts } from "./PhoneAlerts";

const REFUSED: Record<string, string> = {
  not_invited: "That Google account isn't on the invite list. Ask the app's owner to add you, or try another account.",
  access_denied: "Sign-in was cancelled.",
};

/** Google sends people back with ?error= if it didn't work. Shown once. */
function takeProblem(): string {
  const code = new URLSearchParams(location.search).get("error");
  if (!code) return "";
  history.replaceState(null, "", location.pathname);
  return REFUSED[code] ?? "Sign-in didn't work. Try again.";
}

export function Account({ route }: { route: Route }) {
  const [me, setMe] = useState<Me | null>(null);
  const [ready, setReady] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const section = useRef<HTMLElement>(null);
  const scrollHere = useRef(false);

  useEffect(() => {
    const look = () => setMe(readAccount());
    look();
    const refused = takeProblem();
    setProblem(refused);
    scrollHere.current = Boolean(refused) || location.hash === "#account";
    window.addEventListener(SYNCED, look);
    checkAccount().then(
      (found) => {
        // Saved choices are read when a page opens, so open it afresh.
        if (found.changed) location.reload();
        setReady(found.ready);
      },
      (error: Error) => {
        setReady(true);
        setProblem(error.message);
      },
    );
    return () => window.removeEventListener(SYNCED, look);
  }, []);

  // The browser can't do this itself: this part of the page isn't there when it looks.
  useEffect(() => {
    if (ready === null || !scrollHere.current) return;
    scrollHere.current = false;
    section.current?.scrollIntoView();
  }, [ready]);

  const attempt = async (job: () => Promise<void>) => {
    setBusy(true);
    setProblem("");
    try {
      await job();
    } catch (error) {
      setProblem((error as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <section aria-labelledby="account" ref={section}>
        <h2 id="account">Your account</h2>
        {me ? (
          <>
            <p>Signed in as {me.email}. Your trips are backed up while the app is open.</p>
            <div className="account-actions">
              <button type="button" className="text-button" disabled={busy} onClick={() => attempt(signOut)}>
                Sign out
              </button>
              {!me.owner && (
                <button type="button" className="text-button" disabled={busy}
                  onClick={() => {
                    if (confirm("Delete your account, alerts and backed-up trips? Trips on this phone stay.")) {
                      attempt(deleteAccount);
                    }
                  }}>
                  Delete my account
                </button>
              )}
            </div>
          </>
        ) : ready === null ? (
          <p role="status">Checking…</p>
        ) : ready ? (
          <>
            <p>Sign in for train alerts, notifications and a backup of your trips. It&apos;s invite only.</p>
            <button type="button" className="secondary google" disabled={busy} onClick={() => attempt(signIn)}>
              <FcGoogle aria-hidden /> Sign in with Google
            </button>
            <p className="muted">
              The app keeps your name, email address, alert trains, trips and ticket price in its
              owner&apos;s database. You can delete them here at any time.{" "}
              <Link href="/privacy">Privacy</Link>
            </p>
          </>
        ) : (
          <p>Sign-in isn&apos;t set up yet. The README says which settings to add in Vercel.</p>
        )}
        {problem && <p className="field-error" role="alert">{problem}</p>}
      </section>
      {me && (
        <section aria-labelledby="alerts">
          <h2 id="alerts">Train alerts</h2>
          <AlertTrains key={me.id} route={route} />
        </section>
      )}
      <PhoneAlerts key={me?.id} signedIn={Boolean(me)} />
      {me?.owner && <People />}
    </>
  );
}
