import { describe, expect, it } from "vitest";
import {
  calculateDailyMomentum,
  calculateWorkStreak,
  expenseMotivation,
  tripMotivation,
} from "@/lib/motivation";
import type { AppData, Income } from "@/lib/store";

const income = (date: string, amount = 100): Income => ({
  id: date,
  date,
  amount,
  platform: "פרטי",
  commissionPct: 0,
  tip: 0,
  hours: 1,
  km: 0,
});

const data = (incomes: Income[] = []): AppData => ({
  incomes,
  expenses: [],
  trips: [],
  vehicle: { make: "", model: "", year: "", plate: "", type: "petrol", consumption: 12 },
  settings: {
    dailyGoal: 500,
    fixedMonthlyExpenses: 2_200,
    workDaysPerMonth: 22,
    defaultCommissionPct: 0,
    currency: "₪",
    fuelPrice: 7.4,
    fuelPriceHistory: [],
  },
});

describe("work streak", () => {
  it("counts only days with a recorded income", () => {
    expect(
      calculateWorkStreak(
        [income("2026-10-06"), income("2026-10-07"), income("2026-10-08")],
        "2026-10-08",
      ).current,
    ).toBe(3);
  });

  it("does not require reaching the 500 daily goal", () => {
    const streak = calculateWorkStreak(
      [income("2026-10-07", 1), income("2026-10-08", 1)],
      "2026-10-08",
    );
    expect(streak.current).toBe(2);
    expect(streak.activeToday).toBe(true);
  });

  it("a Saturday off does not break the streak and does not count", () => {
    // 2026-10-10 is a Saturday.
    const days = ["2026-10-08", "2026-10-09", "2026-10-11", "2026-10-12"].map((d) => income(d));
    expect(calculateWorkStreak(days, "2026-10-12")).toMatchObject({ current: 4, best: 4 });
    // On the Saturday itself, and on Sunday before the first income, it is still alive.
    expect(calculateWorkStreak(days.slice(0, 2), "2026-10-10").current).toBe(2);
    expect(calculateWorkStreak(days.slice(0, 2), "2026-10-11").current).toBe(2);
    expect(calculateWorkStreak(days.slice(0, 2), "2026-10-12").current).toBe(0);
  });

  it("a worked Saturday counts like any day", () => {
    const days = ["2026-10-09", "2026-10-10", "2026-10-11"].map((d) => income(d));
    expect(calculateWorkStreak(days, "2026-10-11").current).toBe(3);
  });

  it("a trip without income does not preserve the streak", () => {
    expect(calculateWorkStreak([income("2026-10-06")], "2026-10-08").current).toBe(0);
  });
});

describe("daily journey", () => {
  it("moves from start to stability after the first income", () => {
    expect(calculateDailyMomentum(data(), "2026-10-08").stage).toBe("start");
    expect(calculateDailyMomentum(data([income("2026-10-08", 120)]), "2026-10-08").stage).toBe(
      "stability",
    );
  });

  it("marks victory at the concrete 500 goal", () => {
    expect(calculateDailyMomentum(data([income("2026-10-08", 500)]), "2026-10-08").stage).toBe(
      "victory",
    );
  });

  it("counts the day's costs once: they are in the net, not in the break-even", () => {
    // Fixed 2,200 over 22 days = 100 a day. 250 in, 100 out: 150 net covers it.
    const d = data([income("2026-10-08", 250)]);
    d.expenses.push({ id: "e", date: "2026-10-08", category: "parking", amount: 100 });
    const m = calculateDailyMomentum(d, "2026-10-08");
    expect(m.net).toBe(150);
    expect(m.breakEven).toBe(100);
  });

  it("does not announce the goal when the trip's fuel keeps the day below it", () => {
    // 12 km/l at 7.4: 120 km = 74 ₪ of fuel. 520 in is only 446 net.
    const trip = { date: "2026-10-08", km: 120, seconds: 3600 };
    const m = tripMotivation(data(), trip, {
      date: "2026-10-08",
      amount: 520,
      platform: "פרטי",
      commissionPct: 0,
      tip: 0,
      hours: 1,
    });
    expect(m.milestone).toBe("break-even");
    expect(m.message).toContain("54 ₪");
  });

  it("reports the exact recovery amount after an expense drops below break-even", () => {
    const before = data([income("2026-10-08", 150)]);
    const feedback = expenseMotivation(before, {
      date: "2026-10-08",
      category: "parking",
      amount: 100,
    });
    expect(feedback.tone).toBe("corrective");
    expect(feedback.message).toContain("50 ₪");
  });
});
