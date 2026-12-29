"use client";

import { useEffect } from "react";
import { keepBackedUp } from "./session";

/** Work that goes on whichever page is open. */
export function Background() {
  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(console.error);
    }
    return keepBackedUp();
  }, []);
  return null;
}
