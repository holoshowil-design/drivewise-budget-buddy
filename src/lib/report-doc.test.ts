import { describe, expect, it } from "vitest";
import { buildReportHtml, reportFileName } from "./report-doc";
import { drawParts, pageCuts } from "./report-pdf";

const totals = {
  gross: 1000,
  commission: 150,
  incomeNet: 850,
  fuelEstimated: 120,
  fuelActual: 0,
  otherExpenses: 30,
  costs: 150,
  net: 700,
  km: 200,
  betweenKm: 0,
  betweenSeconds: 0,
  hours: 10,
  daysWorked: 2,
  tripCount: 0,
  recordCount: 2,
  refuels: 0,
  privateKm: 0,
  privateFuel: 0,
  idleUnits: 0,
};

describe("buildReportHtml", () => {
  it("escapes notes and shows the totals", () => {
    const html = buildReportHtml({
      title: "דוח",
      period: "אוקטובר",
      currency: "₪",
      totals,
      days: [],
      incomes: [
        {
          id: "1",
          date: "2026-10-01",
          amount: 1000,
          platform: "Gett",
          commissionPct: 15,
          tip: 0,
          hours: 10,
          km: 0,
          note: "<script>x</script>",
        },
      ],
      expenses: [],
      trips: [],
    });
    expect(html).not.toContain("<script>x");
    expect(html).toContain("&lt;script&gt;x");
    expect(html).toContain("700 ₪");
    expect(html).toContain("82%"); // 700 / 850
  });
});

describe("report money line", () => {
  it("shows the tips, so gross, commission and net add up, and lists by date", () => {
    const income = (id: string, date: string, tip: number) => ({
      id,
      date,
      amount: 100,
      platform: "פרטי",
      commissionPct: 0,
      tip,
      hours: 0,
      km: 0,
    });
    const html = buildReportHtml({
      title: "דוח",
      period: "",
      currency: "₪",
      totals,
      days: [],
      incomes: [income("b", "2026-10-09", 7), income("a", "2026-10-02", 6)],
      expenses: [],
      trips: [],
    });
    expect(html).toContain("טיפים <bdi>13 ₪</bdi>");
    expect(html.indexOf("2.10.26")).toBeLessThan(html.indexOf("9.10.26"));
  });
});

describe("long reports", () => {
  it("sums up by month and leaves the single rides to the CSV", () => {
    const trips = Array.from({ length: 401 }, (_, i) => ({
      id: String(i),
      date: "2026-10-01",
      km: 5,
      seconds: 600,
    }));
    const base = { title: "דוח", period: "", currency: "₪", totals, days: [], incomes: [] };
    const long = buildReportHtml({ ...base, expenses: [], trips });
    expect(long).toContain("פירוט לפי חודשים");
    expect(long).not.toContain("נסיעות GPS");
    const short = buildReportHtml({ ...base, expenses: [], trips: trips.slice(0, 5) });
    expect(short).toContain("נסיעות GPS");
    expect(short).not.toContain("פירוט לפי חודשים");
  });
});

describe("pageCuts", () => {
  it("cuts between blocks, never through one", () => {
    const blocks = [
      { top: 0, bottom: 90 },
      { top: 90, bottom: 180 },
      { top: 180, bottom: 270 },
    ];
    expect(pageCuts(blocks, 270, 200)).toEqual([
      [0, 180],
      [180, 270],
    ]);
  });

  it("finds the edge between rows that end at a fraction of a pixel", () => {
    const rows = Array.from({ length: 30 }, (_, i) => ({ top: i * 30.4, bottom: (i + 1) * 30.4 }));
    for (const [, to] of pageCuts(rows, 912, 200))
      expect(to / 30.4 - Math.round(to / 30.4)).toBeCloseTo(0, 5);
  });

  it("cuts a block taller than a page at the page size", () => {
    expect(pageCuts([{ top: 0, bottom: 500 }], 500, 200)).toEqual([
      [0, 200],
      [200, 400],
      [400, 500],
    ]);
  });
});

describe("drawParts", () => {
  it("keeps every page once, in parts no taller than the limit", () => {
    const pages = Array.from({ length: 23 }, (_, i): [number, number] => [
      i * 1000,
      i * 1000 + 1000,
    ]);
    const parts = drawParts(pages, 5000);
    expect(parts.flat()).toEqual(pages);
    for (const p of parts) expect(p[p.length - 1][1] - p[0][0]).toBeLessThanOrEqual(5000);
    expect(parts).toHaveLength(5);
  });
});

describe("reportFileName", () => {
  const rec = (date: string) => ({ date }) as never;
  it("names all records by their own first and last day", () => {
    const records = { incomes: [rec("2026-03-04")], expenses: [rec("2026-01-02")], trips: [] };
    expect(reportFileName("0000-01-01", "9999-12-31", records)).toBe(
      "driver-report-2026-01-02-to-2026-03-04",
    );
  });
  it("names one day once", () => {
    const none = { incomes: [], expenses: [], trips: [] };
    expect(reportFileName("2026-03-04", "2026-03-04", none)).toBe("driver-report-2026-03-04");
  });
});
