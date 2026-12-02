import { afterEach, describe, expect, it, vi } from "vitest";
import {
  X_URL,
  browserMode,
  hasInAppBrowser,
  isNativeApp,
  openInBrowser,
  webViewOptions,
} from "@/lib/inapp-browser";

function installBridge(over: Record<string, unknown> = {}) {
  const calls: { plugin: string; method: string; options?: unknown }[] = [];
  const capacitor = {
    isNativePlatform: () => true,
    Plugins: { InAppBrowser: {} },
    nativePromise: vi.fn(async (plugin: string, method: string, options?: unknown) => {
      calls.push({ plugin, method, options });
    }),
    ...over,
  };
  const open = vi.fn();
  vi.stubGlobal("window", { Capacitor: capacitor, open });
  return { calls, capacitor, open };
}

// The tests run without a DOM, so `window` exists only where a test stubs it.
afterEach(() => vi.unstubAllGlobals());

describe("the in-app browser in the installed app", () => {
  it("is available only with the native bridge and the plugin", () => {
    expect(hasInAppBrowser()).toBe(false);
    installBridge();
    expect(hasInAppBrowser()).toBe(true);
  });

  it("is not available when the app has no such plugin", () => {
    installBridge({ Plugins: {} });
    expect(hasInAppBrowser()).toBe(false);
  });

  it("opens X in the app's own window, with a navigation toolbar", async () => {
    const { calls } = installBridge();
    expect(await openInBrowser()).toBe("inapp");
    expect(calls).toEqual([
      { plugin: "InAppBrowser", method: "openWebView", options: webViewOptions(X_URL) },
    ]);
    expect(webViewOptions(X_URL)).toMatchObject({
      toolbarType: "navigation",
      showReloadButton: true,
      openBlankTargetInWebView: true,
      preventDeeplink: true,
    });
    // pull-to-refresh fought with ordinary scrolling and was dropped
    expect(webViewOptions(X_URL)).not.toHaveProperty("enableReloadGesture");
  });

  it("reports a failure instead of opening a tab when the plugin throws", async () => {
    const { open } = installBridge({
      nativePromise: vi.fn(async () => {
        throw new Error("boom");
      }),
    });
    expect(await openInBrowser()).toBe("failed");
    expect(open).not.toHaveBeenCalled();
  });
});

describe("an installed app built without the plugin", () => {
  it("is told apart from the web and from an app with the plugin", () => {
    expect(browserMode()).toBe("tab");
    installBridge();
    expect(browserMode()).toBe("inapp");
    installBridge({ Plugins: {} });
    expect(isNativeApp()).toBe(true);
    expect(browserMode()).toBe("needs-update");
  });

  it("never hands the page to another browser app", async () => {
    const { open, calls } = installBridge({ Plugins: {} });
    expect(await openInBrowser()).toBe("needs-update");
    expect(open).not.toHaveBeenCalled();
    expect(calls).toEqual([]);
  });
});

describe("the browser without the installed app", () => {
  it("opens a new tab, with no access to this page", async () => {
    const open = vi.fn();
    vi.stubGlobal("window", { open });
    expect(await openInBrowser()).toBe("tab");
    expect(open).toHaveBeenCalledWith(X_URL, "_blank", "noopener,noreferrer");
  });

  it("has no bridge to call", async () => {
    vi.stubGlobal("window", {});
    expect(hasInAppBrowser()).toBe(false);
    expect(isNativeApp()).toBe(false);
  });
});

describe("the plugin's two ids", () => {
  it("is found under the maintained package's id and the older one", async () => {
    installBridge({ Plugins: { CapgoInAppBrowser: {} } });
    expect(hasInAppBrowser()).toBe(true);
    const { calls } = installBridge({ Plugins: { CapgoInAppBrowser: {} } });
    await openInBrowser();
    expect(calls[0]).toMatchObject({ plugin: "CapgoInAppBrowser", method: "openWebView" });
    const old = installBridge({ Plugins: { InAppBrowser: {} } });
    await openInBrowser();
    expect(old.calls[0]).toMatchObject({ plugin: "InAppBrowser", method: "openWebView" });
  });
});
