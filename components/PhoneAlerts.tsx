"use client";

import { useEffect, useState } from "react";

type State = "checking" | "install" | "unsupported" | "blocked" | "off" | "on";

const toBytes = (key: string) =>
  Uint8Array.from(atob(key.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

async function current(): Promise<State> {
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
    // iPhones only offer notifications to apps on the Home Screen.
    const apple = /iPhone|iPad/.test(navigator.userAgent);
    return apple && !matchMedia("(display-mode: standalone)").matches ? "install" : "unsupported";
  }
  if (Notification.permission === "denied") return "blocked";
  const worker = await navigator.serviceWorker.getRegistration();
  return (await worker?.pushManager.getSubscription()) ? "on" : "off";
}

async function ask(method: string, init: RequestInit = {}) {
  const res = await fetch("/api/push", { method, ...init });
  const body = await res.json();
  if (!res.ok) throw new Error(body.error.message);
  return body;
}

export function PhoneAlerts() {
  const [state, setState] = useState<State>("checking");
  const [key, setKey] = useState("");
  const [secret, setSecret] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  useEffect(() => {
    current().then((now) => {
      setState(now);
      // Fetched ahead: iPhones want the permission question to follow the tap directly.
      if (now === "off") {
        ask("GET").then((r) => setKey(r.publicKey), (e: Error) => setProblem(e.message));
      }
    }).catch(() => setState("unsupported"));
  }, []);

  const attempt = async (job: () => Promise<State>) => {
    setBusy(true);
    setProblem("");
    try {
      setState(await job());
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  };

  const turnOn = () =>
    attempt(async () => {
      const permission = await Notification.requestPermission();
      if (permission === "denied") return "blocked";
      if (permission !== "granted") return "off";
      const worker = await navigator.serviceWorker.ready;
      const applicationServerKey = toBytes(key || (await ask("GET")).publicKey);
      const subscription = await worker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey });
      try {
        await ask("POST", {
          headers: { Authorization: `Bearer ${secret.trim()}`, "Content-Type": "application/json" },
          body: JSON.stringify(subscription),
        });
      } catch (error) {
        await subscription.unsubscribe(); // Or it would look switched on.
        throw error;
      }
      setSecret("");
      return "on";
    });

  const turnOff = () =>
    attempt(async () => {
      const worker = await navigator.serviceWorker.ready;
      const subscription = await worker.pushManager.getSubscription();
      if (subscription) {
        const { endpoint } = subscription;
        await subscription.unsubscribe();
        // If this fails, the server finds out for itself next time it sends.
        await ask("DELETE", { body: JSON.stringify({ endpoint }) }).catch(() => {});
      }
      return "off";
    });

  return (
    <section aria-labelledby="phone-alerts">
      <h2 id="phone-alerts">Phone notifications</h2>
      {state === "install" && (
        <p>
          Add this app to your Home Screen first: tap Share, then Add to Home Screen. Then open it
          from there and come back to this page.
        </p>
      )}
      {state === "unsupported" && <p>This browser doesn&apos;t support notifications.</p>}
      {state === "blocked" && (
        <p>
          Notifications are blocked for this app. Allow them in your phone&apos;s settings, then open
          the app again.
        </p>
      )}
      {state === "on" && (
        <>
          <p>On. This phone gets the same alerts as your email.</p>
          <button type="button" className="text-button" onClick={turnOff} disabled={busy}>
            Turn off
          </button>
        </>
      )}
      {state === "off" && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            turnOn();
          }}
        >
          <p>Get your train alerts on your lock screen, as well as by email.</p>
          <label className="field">
            <span>Your CRON_SECRET, to prove it&apos;s your app</span>
            <input type="password" autoComplete="off" required value={secret}
              onChange={(e) => setSecret(e.target.value)} />
          </label>
          <button type="submit" className="primary" disabled={busy}>
            {busy ? "Turning on…" : "Turn on notifications"}
          </button>
        </form>
      )}
      {problem && <p className="field-error" role="alert">{problem}</p>}
    </section>
  );
}
