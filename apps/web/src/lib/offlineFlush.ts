/** Keys used for the offline close marker. */
export const OFFLINE_FLUSH_KEY = "merchant.offline.flushedAt";

/** Write the close marker so the next open knows a flush happened. */
export function flushOfflineCopy(): void {
  try {
    window.localStorage.setItem(OFFLINE_FLUSH_KEY, new Date().toISOString());
  } catch {
    // A blocked store cannot hold the note; the shelf is still on the phone.
  }
}

/**
 * Register the pagehide and visibilitychange (hidden) save path.
 * Returns a cleanup that removes both listeners.
 */
export function registerOfflineFlush(): () => void {
  const onPageHide = () => flushOfflineCopy();
  const onVisibility = () => {
    if (document.visibilityState === "hidden") flushOfflineCopy();
  };
  window.addEventListener("pagehide", onPageHide);
  document.addEventListener("visibilitychange", onVisibility);
  return () => {
    window.removeEventListener("pagehide", onPageHide);
    document.removeEventListener("visibilitychange", onVisibility);
  };
}