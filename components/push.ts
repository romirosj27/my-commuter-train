"use client";

/** Calls the notifications endpoint. Throws with a message for the user. */
export async function askPush(method: string, init: RequestInit = {}) {
  const res = await fetch("/api/push", { method, ...init });
  const body = await res.json();
  if (!res.ok) throw new Error(body.error.message);
  return body;
}

/** Stops notifications on this phone. */
export async function leavePush() {
  const worker = await navigator.serviceWorker?.getRegistration();
  const subscription = await worker?.pushManager?.getSubscription();
  if (!subscription) return;
  const { endpoint } = subscription;
  await subscription.unsubscribe();
  // If this fails, the server finds out for itself next time it sends.
  await askPush("DELETE", { body: JSON.stringify({ endpoint }) }).catch(() => {});
}
