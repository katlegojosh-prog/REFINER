import { useCallback, useEffect, useMemo, useState } from "react";

import {
  applyAppearance,
  applyShopPolicy,
  loadDeviceSettings,
  loadSettings,
  prefersDark,
  saveToAccount,
  saveToDevice,
  type Settings,
} from "./settings";

/**
 * One settings object for the whole app. A change is written to the account
 * and the device at once and applied to the document in the same tick, so the
 * preview under the control is the real screen, not a picture of it.
 */
export function useSettings(uid: string | null) {
  const [settings, setSettings] = useState<Settings>(() =>
    uid ? loadSettings(uid) : loadDeviceSettings(),
  );

  // A different person on the same phone gets their own choices.
  useEffect(() => {
    setSettings(loadSettings(uid));
  }, [uid]);

  useEffect(() => {
    applyAppearance(settings.appearance);
    applyShopPolicy(settings.shop);
  }, [settings]);

  // "Follow my phone" has to keep following it.
  useEffect(() => {
    if (settings.appearance.mode !== "phone") return;
    if (typeof window.matchMedia !== "function") return;
    const query = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = (): void => applyAppearance(settings.appearance);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, [settings]);

  const update = useCallback(
    (change: (current: Settings) => Settings) => {
      setSettings((current) => {
        const next = change(current);
        saveToDevice(next);
        if (uid) saveToAccount(uid, next);
        return next;
      });
    },
    [uid],
  );

  const appearance = useMemo(() => settings.appearance, [settings]);

  return { settings, update, appearance, currentlyDark: prefersDark() };
}
