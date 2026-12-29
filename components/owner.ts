"use client";

import { mergeTrips, pickSettings, type Backup } from "@/lib/backup";
import { loadTrips, saveTrips, TRIPS_CHANGED } from "@/lib/journeys";

const KEY = "ownerKey";
const BACKED_UP = "backedUp";
/** Sent when the backup has run, or this phone has been locked or unlocked. */
export const SYNCED = "trips-synced";

export const readOwner = () => localStorage.getItem(KEY);
export const readBackedUp = () => Number(localStorage.getItem(BACKED_UP)) || null;
const announce = () => window.dispatchEvent(new Event(SYNCED));

export function lock() {
  localStorage.removeItem(KEY);
  localStorage.removeItem(BACKED_UP);
  announce();
}

/** Calls the app's private endpoints. Throws with a message for the user. */
export async function ownerFetch<T>(path: string, init: RequestInit = {}, key = readOwner()): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, { cache: "no-store", ...init, headers: { ...init.headers, Authorization: `Bearer ${key}` } });
  } catch {
    throw new Error("No connection. Try again when you have signal.");
  }
  const body = await res.json().catch(() => null);
  if (res.ok) return body;
  if (body?.error?.code === "locked" && key === readOwner()) lock(); // CRON_SECRET has changed.
  throw new Error(body?.error?.message ?? "Something went wrong.");
}

export async function unlock(secret: string) {
  const { key } = await ownerFetch<{ key: string }>("/api/unlock", { method: "POST" }, secret);
  localStorage.setItem(KEY, key);
  const restored = await syncTrips().catch(() => false);
  announce();
  return restored;
}

let running: Promise<boolean> | null = null;
let again = false;

async function syncOnce(): Promise<boolean> {
  const key = readOwner();
  if (!key) return false;
  const saved = await ownerFetch<Backup>("/api/backup", {
    method: "POST",
    body: JSON.stringify({ ...loadTrips(), settings: pickSettings({ ...localStorage }) }),
  });
  if (readOwner() !== key) return false; // Locked while waiting.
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
