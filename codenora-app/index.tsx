import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { registerSW } from "virtual:pwa-register";

import "./sentry";
import "./index.scss";

import { AppShell } from "./src/shell/AppShell";
import { PlatformAuthProvider } from "./src/platform/context/PlatformAuthContext";
import { Router } from "./src/platform/router";

window.__EXCALIDRAW_SHA__ = import.meta.env.VITE_APP_GIT_SHA;

// In development or when requested, cleanly purge stale service workers and caches
if (import.meta.env.DEV && typeof window !== "undefined") {
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.getRegistrations().then((registrations) => {
      for (const registration of registrations) {
        registration.unregister().catch(() => {});
      }
    });
  }
  if ("caches" in window) {
    caches.keys().then((keys) => {
      for (const key of keys) {
        caches.delete(key).catch(() => {});
      }
    });
  }
} else if (import.meta.env.PROD) {
  registerSW();
}

const rootElement = document.getElementById("root")!;
const root = createRoot(rootElement);

root.render(
  <StrictMode>
    <Router>
      <PlatformAuthProvider>
        <AppShell />
      </PlatformAuthProvider>
    </Router>
  </StrictMode>,
);

