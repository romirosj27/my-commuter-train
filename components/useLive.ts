"use client";

import { useCallback, useEffect, useState } from "react";
import type { LiveErrorCode } from "@/lib/live/types";

const POLL_MS = 60_000;

export interface LiveError {
  code: LiveErrorCode | "offline";
  message: string;
}

interface State<T> {
  url: string | null;
  data: T | null;
  error: LiveError | null;
}

const read = <T,>(key: string): T | null => {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
};

/**
 * Polls a live endpoint while the app is on screen, and again as soon as it returns to the
 * foreground. The last good answer is kept on the phone so a signal drop never blanks the screen.
 */
export function useLive<T>(url: string | null) {
  const [state, setState] = useState<State<T>>({ url: null, data: null, error: null });
  const [loading, setLoading] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!url) return;
    const controller = new AbortController();
    const key = `live:${url}`;
    let last = 0;
    let busy = false;

    setState((s) => (s.url === url ? s : { url, data: read<T>(key), error: null }));

    const load = async () => {
      if (busy) return;
      busy = true;
      last = Date.now();
      setLoading(true);
      try {
        const res = await fetch(url, { signal: controller.signal, cache: "no-store" });
        const body = await res.json();
        if (controller.signal.aborted) return;
        if (!res.ok) {
          setState((s) => ({ ...s, error: body.error }));
        } else {
          setState({ url, data: body, error: null });
          try {
            localStorage.setItem(key, JSON.stringify(body));
          } catch {
            // Storage full or blocked: only the offline copy is lost.
          }
        }
      } catch {
        if (controller.signal.aborted) return;
        setState((s) => ({
          ...s,
          error: { code: "offline", message: "No connection. Trying again shortly." },
        }));
      } finally {
        busy = false;
        if (!controller.signal.aborted) setLoading(false);
      }
    };

    const tick = () => {
      if (document.visibilityState === "visible" && Date.now() - last >= POLL_MS) load();
    };
    const reconnect = () => load();

    load();
    const timer = setInterval(tick, 5_000);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("online", reconnect);
    return () => {
      controller.abort();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("online", reconnect);
    };
  }, [url, attempt]);

  const refresh = useCallback(() => setAttempt((n) => n + 1), []);
  const current = state.url === url;
  return {
    data: current ? state.data : null,
    error: current ? state.error : null,
    loading,
    refresh,
  };
}
