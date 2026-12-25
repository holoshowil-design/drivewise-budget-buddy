import { afterEach, describe, expect, it, vi } from "vitest";
import { load, save } from "@/lib/store";
import { appData, appDataApi, income, installBrowser, trip } from "@/test/fixtures";

vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));

let uninstall: (() => void) | undefined;
afterEach(() => {
  uninstall?.();
  uninstall = undefined;
});

const KEY = "driver-app-v1";

describe("a phone with no room left", () => {
  it("keeps the new record in use, and stores it with the next save that works", () => {
    uninstall = installBrowser(appData({ incomes: [income({ id: "a" })] }));
    const write = localStorage.setItem;
    localStorage.setItem = () => {
      throw new Error("QuotaExceededError");
    };
    const first = load();
    save({ ...first, incomes: [...first.incomes, income({ id: "b" })] });
    expect(load().incomes.map((i) => i.id)).toEqual(["a", "b"]);

    localStorage.setItem = write;
    const second = load();
    save({ ...second, incomes: [...second.incomes, income({ id: "c" })] });
    const stored = JSON.parse(localStorage.getItem(KEY)!);
    expect(stored.incomes.map((i: { id: string }) => i.id)).toEqual(["a", "b", "c"]);
  });

  it("puts unreadable data aside instead of losing it", () => {
    uninstall = installBrowser();
    localStorage.setItem(KEY, "{broken");
    expect(load().incomes).toEqual([]);
    save(appData());
    expect(localStorage.getItem("driver-app-v1-unreadable")).toBe("{broken");
  });
});

describe("moving a trip's income to another day", () => {
  it("moves the trip too, so its fuel is on the same day", () => {
    uninstall = installBrowser(
      appData({
        incomes: [income({ id: "i", tripId: "t" })],
        trips: [trip({ id: "t", incomeId: "i" })],
      }),
    );
    appDataApi().updateIncome("i", { date: "2026-10-05" });
    expect(load().trips[0].date).toBe("2026-10-05");
  });
});
