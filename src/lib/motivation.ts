import {
  filterByDate,
  netFromIncome,
  netProfit,
  todayISO,
  type AppData,
  type Expense,
  type Income,
  type Settings,
  type Trip,
} from "@/lib/store";

export type DailyStage = "start" | "stability" | "victory";

export type WorkStreak = {
  current: number;
  best: number;
  activeToday: boolean;
  milestone: 3 | 7 | 14 | 30 | null;
};

export type DailyMomentum = {
  stage: DailyStage;
  net: number;
  breakEven: number;
  goal: number;
  progress: number;
  remaining: number;
};

function isoFromDate(date: Date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

function previousDay(iso: string) {
  const date = new Date(`${iso}T12:00:00`);
  date.setDate(date.getDate() - 1);
  return isoFromDate(date);
}

const isSaturday = (iso: string) => new Date(`${iso}T12:00:00`).getDay() === 6;

/** The day a streak continues from: yesterday, or Friday when yesterday was a Saturday off. */
function previousWorkDay(iso: string, worked: Set<string>) {
  const day = previousDay(iso);
  return isSaturday(day) && !worked.has(day) ? previousDay(day) : day;
}

/**
 * An income on a calendar day is the sole rule for preserving the work streak. A Saturday
 * without work does not break it (and does not count): it is the weekly day off.
 */
export function calculateWorkStreak(incomes: Income[], today = todayISO()): WorkStreak {
  const days = [
    ...new Set(incomes.filter((income) => income.amount > 0).map((income) => income.date)),
  ].sort();
  if (days.length === 0) return { current: 0, best: 0, activeToday: false, milestone: null };

  const daySet = new Set(days);
  let best = 1;
  let run = 1;
  for (let index = 1; index < days.length; index += 1) {
    run = previousWorkDay(days[index], daySet) === days[index - 1] ? run + 1 : 1;
    best = Math.max(best, run);
  }

  const activeToday = days.includes(today);
  const anchor = activeToday ? today : previousWorkDay(today, daySet);
  let current = 0;
  let cursor = anchor;
  while (daySet.has(cursor)) {
    current += 1;
    cursor = previousWorkDay(cursor, daySet);
  }
  const milestone =
    activeToday && [3, 7, 14, 30].includes(current) ? (current as 3 | 7 | 14 | 30) : null;
  return { current, best, activeToday, milestone };
}

/**
 * The net a work day needs to cover its share of the fixed monthly expenses. The day's own
 * costs are not added: they are already taken off the net it is compared with.
 */
export function dailyBreakEven(
  settings: Pick<Settings, "fixedMonthlyExpenses" | "workDaysPerMonth">,
) {
  return Math.round(settings.fixedMonthlyExpenses / Math.max(1, settings.workDaysPerMonth));
}

export function calculateDailyMomentum(data: AppData, date = todayISO()): DailyMomentum {
  const incomes = filterByDate(data.incomes, date);
  const expenses = filterByDate(data.expenses, date);
  const trips = filterByDate(data.trips ?? [], date);
  const net = netProfit(incomes, expenses, data.vehicle, data.settings, trips);
  const breakEven = dailyBreakEven(data.settings);
  const goal = data.settings.dailyGoal;
  const stage: DailyStage = incomes.length === 0 ? "start" : net >= goal ? "victory" : "stability";
  const target = stage === "stability" && net < breakEven ? breakEven : goal;
  return {
    stage,
    net,
    breakEven,
    goal,
    progress: target > 0 ? Math.max(0, Math.min(100, Math.round((net / target) * 100))) : 0,
    remaining: Math.max(0, target - net),
  };
}

export type MotivationChange = {
  tone: "positive" | "corrective" | "milestone";
  title: string;
  message: string;
  delta: number;
  milestone?: "streak" | "break-even" | "goal";
};

/** `trip`: the drive that brought the income, whose fuel comes off the same day. */
export function incomeMotivation(
  data: AppData,
  income: Omit<Income, "id">,
  trip?: Omit<Trip, "id">,
): MotivationChange {
  const before = calculateDailyMomentum(data, income.date);
  const afterData = {
    ...data,
    incomes: [...data.incomes, { ...income, id: "motivation-preview" }],
    trips: trip ? [...(data.trips ?? []), { ...trip, id: "motivation-preview" }] : data.trips,
  };
  const after = calculateDailyMomentum(afterData, income.date);
  const delta = netFromIncome({ ...income, id: "motivation-preview" });
  if (before.net < after.goal && after.net >= after.goal)
    return {
      tone: "milestone",
      title: "היעד היומי הושג",
      message: "היום הושלם. כל הכנסה נוספת מגדילה את הרווח.",
      delta,
      milestone: "goal",
    };
  if (before.net < after.breakEven && after.net >= after.breakEven)
    return {
      tone: "milestone",
      title: "עברת לרווח",
      message: `נקודת האיזון מאחוריך. נשארו ${Math.max(0, after.goal - after.net).toFixed(0)} ₪ ליעד.`,
      delta,
      milestone: "break-even",
    };
  if (filterByDate(data.incomes, income.date).length === 0)
    return {
      tone: "positive",
      title: "יום העבודה התחיל",
      message: `הרצף נשמר. נוספו ${delta.toFixed(0)} ₪ נטו.`,
      delta,
    };
  return {
    tone: "positive",
    title: "התקדמות טובה",
    message: `נוספו ${delta.toFixed(0)} ₪ נטו · נשארו ${after.remaining.toFixed(0)} ₪ לתחנה הבאה.`,
    delta,
  };
}

export function expenseMotivation(data: AppData, expense: Omit<Expense, "id">): MotivationChange {
  const before = calculateDailyMomentum(data, expense.date);
  const afterData = {
    ...data,
    expenses: [...data.expenses, { ...expense, id: "motivation-preview" }],
  };
  const after = calculateDailyMomentum(afterData, expense.date);
  if (before.net >= before.breakEven && after.net < after.breakEven)
    return {
      tone: "corrective",
      title: "המספרים עודכנו",
      message: `חזרת מתחת לאיזון. חסרים ${Math.max(0, after.breakEven - after.net).toFixed(0)} ₪ כדי לחזור לרווח.`,
      delta: after.net - before.net,
    };
  return {
    tone: "corrective",
    title: expense.category === "fuel" ? "התדלוק נכנס לחישוב" : "ההוצאה נכנסה לחישוב",
    message: `התמונה נשארת מדויקת. נשארו ${after.remaining.toFixed(0)} ₪ לתחנה הבאה.`,
    delta: after.net - before.net,
  };
}

export function tripMotivation(
  data: AppData,
  trip: Omit<Trip, "id">,
  income?: Omit<Income, "id" | "km" | "tripId"> | null,
) {
  if (income)
    return incomeMotivation(data, { ...income, km: 0, tripId: "motivation-preview" }, trip);
  const before = calculateDailyMomentum(data, trip.date);
  const after = calculateDailyMomentum(
    { ...data, trips: [...data.trips, { ...trip, id: "motivation-preview" }] },
    trip.date,
  );
  return {
    tone: "positive" as const,
    title: "הנסיעה תועדה",
    message: `נוספו ${trip.km.toFixed(1)} ק״מ למעקב. הנטו עודכן לפי עלות הדלק.`,
    delta: after.net - before.net,
  };
}
