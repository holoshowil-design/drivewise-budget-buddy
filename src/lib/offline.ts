import { useSyncExternalStore } from "react";

/**
 * Offline support: registers public/sw.js, which keeps the app's own files so the app opens
 * and works with no signal. The data is already in the phone; sync pushes when back online.
 *
 * Not registered in development or inside Lovable's editor preview, where a saved copy would
 * hide fresh edits. `localStorage["driver-sw-test"] = "1"` turns it on locally for testing.
 */
export function registerOfflineWorker() {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
  if (!shouldRegister()) return;
  const start = () => {
    navigator.serviceWorker
      .register("/sw.js", { scope: "/" })
      .then(() => navigator.serviceWorker.ready)
      .then((reg) => {
        // Keep what this visit already loaded (scripts, styles, pictures, fonts).
        const urls = performance
          .getEntriesByType("resource")
          .map((e) => e.name)
          .filter((u) => /\/assets\/|fonts\.g|\/anim\/|\/characters\/|\/backdrops\//.test(u));
        reg.active?.postMessage({ type: "keep", urls });
        refreshAfterUpdate(reg);
      })
      .catch(() => {
        // No offline copy this time; the app works as before.
      });
  };
  // After the first screen settles, so it never competes with it.
  if (document.readyState === "complete") setTimeout(start, 3000);
  else window.addEventListener("load", () => setTimeout(start, 3000), { once: true });
}

const BUILD_KEY = "driver-offline-build";

/**
 * After a new version is published, saves every tab again: otherwise a tab not opened since
 * would have no saved scripts and break with no signal. The build's main script has a new
 * name in every version. Waits for another visit when the phone saves data.
 */
function refreshAfterUpdate(reg: ServiceWorkerRegistration) {
  const build = document.querySelector<HTMLScriptElement | HTMLLinkElement>(
    'script[type="module"][src*="/assets/"], link[rel="modulepreload"][href*="/assets/"]',
  );
  const name = build && ("src" in build ? build.src : build.href);
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  if (!name || !navigator.onLine || connection?.saveData) return;
  try {
    const known = localStorage.getItem(BUILD_KEY);
    if (known === name) return;
    localStorage.setItem(BUILD_KEY, name);
    // The first install saves the tabs by itself.
    if (known) reg.active?.postMessage({ type: "refresh-tabs" });
  } catch {
    // Storage blocked: tabs are saved again as they are opened.
  }
}

/**
 * A part of the app that loads later (a chart, the PDF export) has a new file name after an
 * update, so a page opened before it can't find the old one. Loads the page again, once.
 */
export function reloadOnMissingPart() {
  const onError = (event: Event) => {
    if (!navigator.onLine) return;
    // Never over something being typed or an open form.
    if (
      document.activeElement?.matches("input, textarea") ||
      document.querySelector('[role="dialog"]')
    )
      return;
    try {
      const last = Number(sessionStorage.getItem("driver-part-reload")) || 0;
      if (Date.now() - last < 60_000) return;
      sessionStorage.setItem("driver-part-reload", String(Date.now()));
    } catch {
      return;
    }
    event.preventDefault();
    window.location.reload();
  };
  window.addEventListener("vite:preloadError", onError);
  return () => window.removeEventListener("vite:preloadError", onError);
}

function shouldRegister(): boolean {
  try {
    if (localStorage.getItem("driver-sw-test") === "1") return true;
  } catch {
    // Storage blocked: decide by the address alone.
  }
  if (import.meta.env.DEV) return false;
  if (window.self !== window.top) return false; // Lovable's editor preview frame
  const host = window.location.hostname;
  if (host === "localhost" || host === "127.0.0.1") return false;
  return !/lovableproject\.com$|^id-preview--/.test(host);
}

function subscribe(cb: () => void) {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
  };
}

/** Live "is there signal" for the UI. */
export function useOnline(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true,
  );
}
