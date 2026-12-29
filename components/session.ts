"use client";

import { mergeTrips, pickSettings, type Backup } from "@/lib/backup";
import { loadTrips, saveTrips, TRIPS_CHANGED } from "@/lib/journeys";
import { leavePush } from "./push";

const KEY = "account";
/** Whose trips are on this phone, remembered after signing out. */
const TRIPS_OF = "tripsOf";
const BACKED_UP = "backedUp";
/** Sent when the backup has run, or someone has signed in or out. */
export const SYNCED = "trips-synced";

export interface Account {
  id: string;
  name: string;
  email: string;
  owner: boolean;
}

export function readAccount(): Account | null {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "null");
  } catch {
    return null;
  }
}
export const readBackedUp = () => Number(localStorage.getItem(BACKED_UP)) || null;
const announce = () => window.dispatchEvent(new Event(SYNCED));

function forget() {
  localStorage.removeItem(KEY);
  localStorage.removeItem(BACKED_UP);
  announce();
}

/** Calls the app's private endpoints. Throws with a message for the user. */
export async function accountFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, { cache: "no-store", ...init });
  } catch {
    throw new Error("No connection. Try again when you have signal.");
  }
  const body = await res.json().catch(() => null);
  if (res.ok) return body;
  if (body?.error?.code === "signed_out") forget();
  throw new Error(body?.error?.message ?? body?.message ?? "Something went wrong.");
}

/** Clears one person's trips and choices, so the next person to sign in doesn't get them. */
async function clearPhone() {
  saveTrips({ journeys: [], deleted: {} });
  for (const name of Object.keys(pickSettings({ ...localStorage }))) localStorage.removeItem(name);
  localStorage.removeItem("swap");
  await leavePush().catch(() => {});
}

/** Finds out who is signed in. `changed` means saved choices on this phone are now different. */
export async function checkAccount(): Promise<{ ready: boolean; changed: boolean }> {
  const { ready, me } = await accountFetch<{ ready: boolean; me: Account | null }>("/api/me");
  localStorage.removeItem("ownerKey"); // From before there were accounts.
  if (!me) {
    if (readAccount()) forget();
    return { ready, changed: false };
  }
  const isNew = readAccount()?.id !== me.id;
  const before = localStorage.getItem(TRIPS_OF);
  const swapped = before !== null && before !== me.id;
  if (swapped) await clearPhone();
  localStorage.setItem(TRIPS_OF, me.id);
  localStorage.setItem(KEY, JSON.stringify(me));
  const restored = isNew && (await syncTrips().catch(() => false));
  announce();
  return { ready, changed: swapped || restored };
}

const post = (path: string, body: object) =>
  accountFetch<{ url?: string }>(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

export async function signIn() {
  const { url } = await post("/api/auth/sign-in/social", {
    provider: "google", callbackURL: "/commute#account", errorCallbackURL: "/commute", disableRedirect: true,
  });
  if (!url) throw new Error("Google sign-in couldn't start. Try again.");
  location.href = url;
}

/** Trips stay on the phone, but it stops getting this person's notifications. */
export async function signOut() {
  await syncTrips().catch(() => {}); // Last chance to back up.
  await post("/api/auth/sign-out", {});
  await leavePush().catch(() => {});
  forget();
}

export async function deleteAccount() {
  await accountFetch("/api/me", { method: "DELETE" });
  await leavePush().catch(() => {});
  forget();
}

let running: Promise<boolean> | null = null;
let again = false;

async function syncOnce(): Promise<boolean> {
  const id = readAccount()?.id;
  if (!id) return false;
  const saved = await accountFetch<Backup>("/api/backup", {
    method: "POST",
    body: JSON.stringify({ ...loadTrips(), settings: pickSettings({ ...localStorage }) }),
  });
  if (readAccount()?.id !== id) return false; // Signed out while waiting.
  // Something may have changed here in the meantime, so combine rather than replace.
  saveTrips(mergeTrips(loadTrips(), saved));
  let restored = false;
  for (const [name, value] of Object.entries(pickSettings(saved.settings))) {
    if (localStorage.getItem(name) !== null) continue;
    localStorage.setItem(name, value);
    restored = true;
  }
  localStorage.setItem(BACKED_UP, String(Date.now()));
  announce();
  return restored;
}

/** Backs up, and brings in trips from other phones. True if it restored settings missing here. */
export function syncTrips(): Promise<boolean> {
  if (running) {
    again = true;
    return running;
  }
  running = syncOnce().finally(() => {
    running = null;
    if (again) {
      again = false;
      syncTrips().catch(() => {});
    }
  });
  return running;
}

/** Keeps the backup current while the app is open. Returns a function that stops it. */
export function keepBackedUp() {
  let timer: ReturnType<typeof setTimeout>;
  const soon = (wait: number) => {
    clearTimeout(timer);
    timer = setTimeout(() => syncTrips().catch(() => {}), wait); // Next change or visit retries.
  };
  const changed = () => soon(1_500);
  const seen = () => {
    if (document.visibilityState === "visible") soon(0);
  };
  seen();
  window.addEventListener(TRIPS_CHANGED, changed);
  window.addEventListener("online", seen);
  document.addEventListener("visibilitychange", seen);
  return () => {
    clearTimeout(timer);
    window.removeEventListener(TRIPS_CHANGED, changed);
    window.removeEventListener("online", seen);
    document.removeEventListener("visibilitychange", seen);
  };
}
