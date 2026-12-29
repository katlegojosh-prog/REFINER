/**
 * A reset mail from the sign-in service returns with `type=recovery` in the
 * address. That is the one moment the app offers a new password straight away.
 */
export function isRecoveryLink(href: string): boolean {
  return /[#?&]type=recovery(?:&|$)/.test(href);
}

/** Drop the long token from the address bar after the new password is saved. */
export function clearRecoveryUrl(): void {
  try {
    window.history.replaceState(null, "", window.location.pathname);
  } catch {
    // A browser that blocks it still opens the app.
  }
}
