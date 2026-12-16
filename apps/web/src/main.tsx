import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { injectSpeedInsights } from "@vercel/speed-insights";

import App from "./App";
import {
  applyAppearance,
  applyShopPolicy,
  loadDeviceSettings,
} from "./settings/settings";
import "./styles.css";

// The device copy is applied before the first paint, so the sign-in screen is
// already in the chosen look and there is no flash of the wrong one.
const device = loadDeviceSettings();
applyAppearance(device.appearance);
applyShopPolicy(device.shop);

// Initialize Vercel Speed Insights
injectSpeedInsights();

const container = document.getElementById("root");
if (!container) {
  throw new Error("Missing #root element in index.html");
}

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
