/** Peer rooms: copy, guidelines and error mapping shared by the UI. All data access is via RPCs. */

export const GUIDELINES = [
  "Share what's worked for you, not prescriptions. Nobody here is your clinician.",
  "No diagnoses, no medication or supplement dosing, no \"push through it\" advice.",
  "No links, emails, phone numbers or social handles, yours or anyone else's.",
  "No body weight, calorie or food-intake numbers. Under-fueling and eating concerns go to Support, not a room.",
  "Be kind. Report anything unsafe; three reports hide a message until a moderator reviews it.",
];

export const REPORT_REASONS: { id: string; label: string }[] = [
  { id: "unsafe_advice", label: "Unsafe advice" },
  { id: "crisis", label: "Someone may be in crisis" },
  { id: "harassment", label: "Harassment" },
  { id: "personal_info", label: "Personal information" },
  { id: "spam", label: "Spam" },
  { id: "other", label: "Other" },
];

const ADJ = ["Steady", "Easy", "Quiet", "Patient", "Gentle", "Calm", "Slow", "Kind"];
const NOUN = ["Heron", "Otter", "Pine", "River", "Fern", "Stone", "Finch", "Tide"];

export function suggestHandle(rand: () => number = Math.random): string {
  const pick = <T,>(a: T[]) => a[Math.floor(rand() * a.length)];
  return `${pick(ADJ)}${pick(NOUN)}${10 + Math.floor(rand() * 90)}`;
}

export const HANDLE_RE = /^[A-Za-z][A-Za-z0-9_-]{2,23}$/;
export const MAX_MESSAGE = 800;

/** Client-side mirror of the server's content filter, so people see the problem before sending. */
export function looksLikePersonalInfo(body: string): boolean {
  return /https?:\/\/|www\.|\b[\w.+-]+@[\w-]+\.[\w.]+\b|(?:\+?\d[\s().-]?){8,}|\b[a-z0-9-]+\.(com|net|org|io|co|me|app)\b/i.test(body);
}

const HINTS: Record<string, string> = {
  not_opted_in: "Set up your anonymous handle first.",
  not_eligible: "This room matches recent check-ins you haven't logged. Rooms follow your synced check-ins from the last 3 days.",
  not_member: "Your time in this room has ended. Rejoin if it still fits your recent check-ins.",
  bad_handle: "Handles can't contain emails or links.",
  bad_length: `Messages need 1–${MAX_MESSAGE} characters.`,
  personal_info: "Links, emails and phone numbers aren't allowed in peer rooms.",
  rate_limited: "You're posting quickly. Take a breather and try again in a minute.",
  own_message: "You can't report or block your own message.",
  not_found: "That message is gone.",
};

export function peerError(e: { code?: string; hint?: string | null; message?: string } | null): string {
  if (!e) return "Something went wrong.";
  if (e.hint && HINTS[e.hint]) return HINTS[e.hint];
  if (e.code === "23505") return "That handle is taken. Try another.";
  if (e.code === "23514") return "Handles are 3–24 letters, numbers, - or _, starting with a letter, and you need to confirm you're 18+.";
  if (e.code === "42501") return "Please sign in again.";
  return "Something went wrong. Please try again.";
}
