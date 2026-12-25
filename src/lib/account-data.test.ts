import { afterEach, describe, expect, it, vi } from "vitest";
import { dataOwner, openAccountData } from "@/lib/account-data";
import { readActive, writeActive } from "@/lib/active-trip";
import { load, save } from "@/lib/store";
import { createSyncEngine, type SyncBackend } from "@/lib/sync";
import { appData, appDataApi, income, installBrowser } from "@/test/fixtures";
import type { AppData } from "@/lib/store";

vi.mock("sonner", () => ({ toast: { error: vi.fn(), info: vi.fn() } }));

let uninstall: (() => void) | undefined;
afterEach(() => {
  uninstall?.();
  uninstall = undefined;
});

const start = (d?: AppData) => {
  uninstall = installBrowser(d);
};
const ids = () => load().incomes.map((x) => x.id);

describe("the phone's data belongs to one account", () => {
  it("data entered before signing up goes to the first account", () => {
    start(appData({ incomes: [income({ id: "mine" })] }));
    expect(openAccountData("a")).toBe("claimed");
    expect(ids()).toEqual(["mine"]);
    expect(dataOwner()).toBe("a");
  });

  it("another account starts clean, and the first one gets everything back", () => {
    start(appData({ incomes: [income({ id: "mine" })] }));
    openAccountData("a");
    expect(openAccountData("b")).toBe("switched");
    expect(ids()).toEqual([]);
    const other = income({ id: "theirs" });
    save({ ...load(), incomes: [other] });

    expect(openAccountData("a")).toBe("switched");
    expect(ids()).toEqual(["mine"]);
    openAccountData("b");
    expect(ids()).toEqual(["theirs"]);
  });

  it("keeps settings and deletions with their account", () => {
    start(appData({ incomes: [income({ id: "x" }), income({ id: "y" })] }));
    openAccountData("a");
    appDataApi().updateSettings({ dailyGoal: 900 });
    appDataApi().removeIncome("x");
    openAccountData("b");
    expect(load().settings.dailyGoal).toBe(500);
    expect(load().meta?.deleted).toEqual({});
    openAccountData("a");
    expect(load().settings.dailyGoal).toBe(900);
    expect(load().meta?.deleted.x).toBeTruthy();
  });

  it("no room to put the data aside: nothing is touched", () => {
    start(appData({ incomes: [income({ id: "mine" })] }));
    openAccountData("a");
    localStorage.setItem = () => {
      throw new Error("QuotaExceededError");
    };
    expect(openAccountData("b")).toBe("blocked");
    expect(ids()).toEqual(["mine"]);
    expect(dataOwner()).toBe("a");
  });

  it("a trip running during the switch is saved to the account that drove it", () => {
    start(appData());
    openAccountData("a");
    writeActive({
      startedAt: Date.now() - 600_000,
      date: "2026-12-25",
      time: "10:00",
      km: 5,
    });
    openAccountData("b");
    expect(readActive()).toBeNull();
    expect(load().trips).toEqual([]);
    openAccountData("a");
    expect(load().trips).toHaveLength(1);
    expect(load().trips[0]).toMatchObject({ km: 5, seconds: 600 });
    expect(load().trips[0].kind).toBeUndefined();
  });
});

describe("syncing two accounts on one phone", () => {
  function cloud() {
    const rows = new Map<string, { data: AppData; version: string }>();
    let n = 0;
    let gate: Promise<void> | null = null;
    const backend: SyncBackend = {
      read: async (u) => {
        await gate;
        const row = rows.get(u);
        return row ? { status: "ok", ...structuredClone(row) } : { status: "empty" };
      },
      write: async (u, data, expected) => {
        if ((rows.get(u)?.version ?? null) !== expected) return { status: "conflict" };
        rows.set(u, { data: structuredClone(data), version: `v${++n}` });
        return { status: "ok", version: `v${n}` };
      },
    };
    return {
      backend,
      of: (u: string) => rows.get(u)?.data.incomes.map((x) => x.id),
      hold() {
        let release = () => {};
        gate = new Promise((r) => (release = r));
        return () => {
          gate = null;
          release();
        };
      },
    };
  }
  const engineFor = (backend: SyncBackend) =>
    createSyncEngine(backend, {
      load,
      save: (d) => save(d, { fromCloud: true }),
      open: (u) => openAccountData(u) !== "blocked",
    });

  it("never puts one account's records in the other's cloud copy", async () => {
    start(appData({ incomes: [income({ id: "mine" })] }));
    const c = cloud();
    const engine = engineFor(c.backend);
    engine.setUser("a");
    await engine.syncNow();
    engine.setUser(null);
    engine.setUser("b");
    await engine.syncNow();
    expect(c.of("a")).toEqual(["mine"]);
    expect(c.of("b")).toEqual([]);
    engine.setUser(null);
  });

  it("an account opened while the last one was still syncing gets synced too", async () => {
    start(appData({ incomes: [income({ id: "mine" })] }));
    const c = cloud();
    const engine = engineFor(c.backend);
    const release = c.hold();
    engine.setUser("a");
    engine.setUser("b");
    release();
    await vi.waitFor(() => expect(engine.getState().status).toBe("synced"));
    expect(c.of("b")).toEqual([]);
    expect(c.of("a")).toBeUndefined();
    engine.setUser("a");
    await vi.waitFor(() => expect(c.of("a")).toEqual(["mine"]));
    engine.setUser(null);
  });
});
