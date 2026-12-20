"use client";

/** Small fetch helpers for the billing routes. Errors come back as readable messages. */
async function post(path: string, body: unknown): Promise<{ url?: string; error?: string }> {
  try {
    const res = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const json = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
    if (!res.ok) return { error: json.error ?? "Something went wrong. Please try again." };
    return json;
  } catch {
    return { error: "You seem to be offline. Please try again." };
  }
}

export const startCheckout = (tier: "plus" | "coach") => post("/api/stripe/checkout", { tier });
export const openPortal = () => post("/api/stripe/portal", {});
export const changeSubscription = (action: "pause" | "resume" | "downgrade" | "keep", months?: number) =>
  post("/api/stripe/subscription", { action, months });
