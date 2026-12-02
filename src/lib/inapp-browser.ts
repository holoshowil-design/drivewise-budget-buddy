/**
 * Opens X in the app's own in-app browser window, isolated from Chrome's cookies.
 *
 * In the installed Android app (drivewise-native, Capacitor) the page opens in a WebView
 * window inside the app, through the @capgo/capacitor-inappbrowser plugin. That is the app's
 * own WebView, so cookies are not shared with Chrome: X starts clean, isolated from any Chrome
 * login. The plugin is reached through the Capacitor bridge the app injects (window.Capacitor),
 * like the GPS plugin, so there is no npm dependency here.
 *
 * In a plain browser there is no such window (X refuses to be shown inside another page), so
 * it opens in a new tab.
 *
 * Inside the installed app, the page is never handed to another browser app: an app build
 * without the plugin asks to be updated instead. (Capacitor sends any link to another host to
 * the system browser, which would open Chrome and share its logins.)
 *
 * This used to be a full in-app browser with an address box, search, DuckDuckGo and a private
 * mode. That was tried twice and removed twice as too much; this is the small, permanent part
 * of it Ari actually wanted: one button, X, isolated from Chrome.
 */

export const X_URL = "https://x.com/";

type Bridge = {
  isNativePlatform?: () => boolean;
  Plugins?: Record<string, unknown>;
  nativePromise?: (plugin: string, method: string, options?: unknown) => Promise<unknown>;
};

/** The plugin's id: the maintained package's, then the older package's (an older app build). */
const PLUGIN_IDS = ["CapgoInAppBrowser", "InAppBrowser"] as const;

function bridge(): Bridge | null {
  if (typeof window === "undefined") return null;
  return ((window as unknown as { Capacitor?: Bridge }).Capacitor ?? null) as Bridge | null;
}

function pluginId(): string | null {
  const b = bridge();
  if (!b?.isNativePlatform?.() || !b.nativePromise) return null;
  return PLUGIN_IDS.find((id) => b.Plugins?.[id]) ?? null;
}

/** True when the installed app has the in-app browser plugin. */
export function hasInAppBrowser(): boolean {
  return pluginId() !== null;
}

/** True inside the installed app (Capacitor native shell), with or without the plugin. */
export function isNativeApp(): boolean {
  return Boolean(bridge()?.isNativePlatform?.());
}

/**
 * How X would open here: "inapp" in the app's own window; "needs-update" in an installed app
 * that was built without the plugin; "tab" in a plain browser.
 */
export function browserMode(): "inapp" | "needs-update" | "tab" {
  if (hasInAppBrowser()) return "inapp";
  return isNativeApp() ? "needs-update" : "tab";
}

/**
 * The options the plugin's openWebView takes: a toolbar with back, forward and reload.
 *
 * enableReloadGesture (pull-to-refresh) was tried and dropped: it fired on an ordinary scroll
 * back up the page, which blocked scrolling. The toolbar reload button is enough.
 */
export function webViewOptions(url: string) {
  return {
    url,
    toolbarType: "navigation",
    showReloadButton: true,
    visibleTitle: true,
    // Links that ask for a new window, and links to the X app, stay in this window.
    openBlankTargetInWebView: true,
    preventDeeplink: true,
  };
}

/**
 * Opens X: in the app's own browser window when the installed app has one; in a new tab on the
 * web; never in another browser app (an installed app without the plugin gives "needs-update").
 */
export async function openInBrowser(
  url: string = X_URL,
): Promise<"inapp" | "tab" | "needs-update" | "failed"> {
  const id = pluginId();
  if (id) {
    try {
      await bridge()!.nativePromise!(id, "openWebView", webViewOptions(url));
      return "inapp";
    } catch {
      return "failed";
    }
  }
  if (isNativeApp()) return "needs-update";
  // noopener makes window.open return null even when it worked, so it can't be checked.
  window.open(url, "_blank", "noopener,noreferrer");
  return "tab";
}
