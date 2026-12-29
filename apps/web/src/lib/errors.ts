/**
 * Plain words for a failed call. The raw text (Firebase codes, Firestore
 * "Missing or insufficient permissions") goes to the console, never to the
 * screen: a shopkeeper cannot act on it.
 */
const PLAIN: [RegExp, string][] = [
  [
    /permission|insufficient|PERMISSION_DENIED/i,
    "You cannot make this change. Ask the owner to check your role.",
  ],
  [
    /unavailable|network|offline|unreachable|could not reach/i,
    "The data could not be reached. Check the connection and try again.",
  ],
  [
    /quota|resource-exhausted/i,
    "The store has reached its daily limit. Try again tomorrow.",
  ],
  [
    /not-found|no document|no longer exists/i,
    "That line is no longer in the store. Reload and look again.",
  ],
  [
    /deadline|timeout|took too long/i,
    "The store took too long to answer. Try again.",
  ],
  [
    /unauthenticated|auth\/|sign in again/i,
    "Your sign-in has ended. Sign in again.",
  ],
  [
    /column .* does not exist|schema cache|could not find/i,
    "The shop data could not be read because the app and the shop database do not match. Ask the owner to update the app.",
  ],
];

export function friendlyError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  // Keep the detail for whoever debugs, out of the shopkeeper's way.
  console.warn("[refiner]", raw);

  for (const [pattern, plain] of PLAIN) {
    if (pattern.test(raw)) return plain;
  }
  return "Something went wrong. Try again.";
}
