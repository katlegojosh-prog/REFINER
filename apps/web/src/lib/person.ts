/**
 * The person at the till. A name is asked once on this phone and then written
 * on every record the app makes. If it is skipped, the sign-in label stands in,
 * so a log never has a blank line and no name is ever invented.
 */

const KEY = "merchant.person.name.v1";
const MAX_NAME = 40;

/** The saved name for this phone, or "". */
export function loadPersonName(): string {
  try {
    const raw = window.localStorage.getItem(KEY);
    return typeof raw === "string" ? raw.trim().slice(0, MAX_NAME) : "";
  } catch {
    return "";
  }
}

/** Save the name on this phone. A blank name clears it. */
export function savePersonName(name: string): string {
  const clean = name.trim().slice(0, MAX_NAME);
  try {
    if (clean) window.localStorage.setItem(KEY, clean);
    else window.localStorage.removeItem(KEY);
  } catch {
    // A blocked store only costs the name; the record keeps its fallback.
  }
  return clean;
}

export type PersonParts = {
  /** The words to show first: the name, or the sign-in label, or a fallback. */
  name: string;
  /** The sign-in label after it, or "" when there is none to add. */
  login: string;
};

/** Name first, sign-in label second. Never blank, never guessed. */
export function personParts(name: string, login: string): PersonParts {
  const cleanName = name.trim();
  const cleanLogin = login.trim();
  if (cleanName) return { name: cleanName, login: cleanLogin };
  return { name: cleanLogin || "Not signed in", login: "" };
}

/** One line: "Katlego (manager@sediba.store)", "Katlego", or "Local demo". */
export function personLine(name: string, login: string): string {
  const parts = personParts(name, login);
  return parts.login ? `${parts.name} (${parts.login})` : parts.name;
}
