import { useChartIntro } from "@/lib/anim/chart-motion";
import { ChartBox } from "@/components/ChartBox";
import { useMemo } from "react";
import { Card, CardContent } from "@/components/ui/card";
import {
  AreaChart,
  Area,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine,
  RadialBarChart,
  RadialBar,
  PolarAngleAxis,
  ReferenceDot,
} from "recharts";
import { CalendarRange, LineChart as LineChartIcon, Gauge } from "lucide-react";
import { filterByRange, monthRange, sumIncomes, totalCosts, fmt, type AppData } from "@/lib/store";
import { daysOf, monthForecast } from "@/lib/calc";
import {
  INK_GRID,
  INK_TICK,
  INK_TOOLTIP,
  InkBar,
  InkKey,
  inkPatterns,
} from "@/components/chart-ink";

const iso = (d: Date) =>
  new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

const tooltipStyle = INK_TOOLTIP;

function SectionTitle({
  icon,
  title,
  hint,
}: {
  icon: React.ReactNode;
  title: string;
  hint?: string;
}) {
  return (
    <div className="mb-3 flex items-center justify-between gap-2">
      <h3 className="flex items-center gap-1.5 text-sm font-semibold">
        <span className="text-primary">{icon}</span>
        {title}
      </h3>
      {hint && <span className="text-[11px] text-muted-foreground">{hint}</span>}
    </div>
  );
}

/** מצטבר חודשי מול קצב היעד */
export function MonthPaceCard({ data }: { data: AppData }) {
  const intro = useChartIntro("month-pace");
  const c = data.settings.currency;
  const now = new Date();
  const { from, to } = monthRange(now.getFullYear(), now.getMonth());
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const today = now.getDate();

  const { series, cum, target, projected } = useMemo(() => {
    const goalMonth = data.settings.dailyGoal * data.settings.workDaysPerMonth;
    const days = daysOf(data);
    let running = 0;
    const series: { day: number; cum: number | null; pace: number }[] = [];
    for (let d = 1; d <= daysInMonth; d++) {
      const date = iso(new Date(now.getFullYear(), now.getMonth(), d));
      if (d <= today) {
        running += days.get(date)?.net ?? 0;
      }
      series.push({
        day: d,
        cum: d <= today ? Math.round(running) : null,
        pace: Math.round((goalMonth / daysInMonth) * d),
      });
    }
    // Same forecast as the dashboard summary (one definition in lib/calc).
    const projected = Math.round(monthForecast(days, data).forecast);
    return { series, cum: Math.round(running), target: goalMonth, projected };
  }, [data, daysInMonth, today]);

  const pct = target > 0 ? Math.round((cum / target) * 100) : 0;
  const paceNow = Math.round((target / daysInMonth) * today);
  const ahead = cum - paceNow;
  void from;
  void to;

  return (
    <Card>
      <CardContent className="p-4">
        <SectionTitle
          icon={<CalendarRange className="h-4 w-4" />}
          title="מצטבר החודש מול קצב היעד"
          hint={`${pct}% מהיעד`}
        />
        <div className="mb-3 flex items-end justify-between">
          <div>
            <div className="num text-2xl font-extrabold tracking-tight">{fmt(cum, c)}</div>
            <div
              className={`text-xs font-medium ${ahead >= 0 ? "text-success" : "text-destructive"}`}
            >
              {ahead >= 0
                ? `מקדים את הקצב ב-${fmt(ahead, c)}`
                : `מפגר אחרי הקצב ב-${fmt(-ahead, c)}`}
            </div>
          </div>
          <div className="text-left">
            <div className="text-[11px] text-muted-foreground">תחזית לסוף החודש</div>
            <div className="num text-base font-bold">{fmt(projected, c)}</div>
          </div>
        </div>
        <div className="h-44">
          <ChartBox id="month-pace">
            <AreaChart data={series} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
              {inkPatterns()}
              <CartesianGrid {...INK_GRID} vertical={false} />
              <XAxis
                dataKey="day"
                tick={INK_TICK}
                tickLine={false}
                axisLine={{ stroke: "var(--ink)", strokeWidth: 1.2 }}
                interval={4}
              />
              <Tooltip
                contentStyle={tooltipStyle}
                labelFormatter={(v) => `יום ${v} בחודש`}
                formatter={(v: number, n) => [fmt(v || 0, c), n === "cum" ? "מצטבר" : "קצב יעד"]}
              />
              <Area
                isAnimationActive={intro}
                type="monotone"
                dataKey="pace"
                stroke="var(--ink)"
                strokeOpacity={0.55}
                strokeDasharray="5 5"
                strokeWidth={1.5}
                fill="none"
                activeDot={false}
              />
              <Area
                isAnimationActive={intro}
                type="monotone"
                dataKey="cum"
                stroke="var(--primary)"
                strokeWidth={2.5}
                fill="url(#ink-hatch)"
                fillOpacity={1}
                connectNulls
                activeDot={{
                  r: 4.5,
                  fill: "var(--mustard)",
                  stroke: "var(--ink)",
                  strokeWidth: 1.4,
                }}
              />
              {/* today: where the line stands now */}
              <ReferenceDot
                x={today}
                y={cum}
                r={5}
                fill="var(--mustard)"
                stroke="var(--ink)"
                strokeWidth={1.5}
                ifOverflow="extendDomain"
              />
            </AreaChart>
          </ChartBox>
        </div>
      </CardContent>
    </Card>
  );
}

/** הכנסות מול הוצאות + קו נטו – 14 ימים */
export function IncomeVsExpenseCard({ data }: { data: AppData }) {
  const intro = useChartIntro("income-vs-expense");
  const c = data.settings.currency;
  const series = useMemo(() => {
    const days = daysOf(data);
    const out: { day: string; income: number; expense: number; net: number }[] = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const date = iso(d);
      const day = days.get(date);
      const income = day?.incomeNet ?? 0;
      const expense = day?.costs ?? 0;
      out.push({
        day: d.toLocaleDateString("he-IL", { day: "numeric", month: "numeric" }),
        income: Math.round(income),
        expense: -Math.round(expense),
        net: Math.round(income - expense),
      });
    }
    return out;
  }, [data]);

  const has = series.some((s) => s.income !== 0 || s.expense !== 0);

  return (
    <Card>
      <CardContent className="p-4">
        <SectionTitle
          icon={<LineChartIcon className="h-4 w-4" />}
          title="הכנסות מול הוצאות"
          hint="14 ימים"
        />
        {has ? (
          <div className="h-48">
            <ChartBox id="income-vs-expense">
              <ComposedChart
                data={series}
                margin={{ top: 4, right: 4, left: 4, bottom: 0 }}
                stackOffset="sign"
              >
                <CartesianGrid {...INK_GRID} vertical={false} />
                <XAxis
                  dataKey="day"
                  tick={INK_TICK}
                  tickLine={false}
                  axisLine={false}
                  interval={2}
                />
                <YAxis hide />
                <ReferenceLine y={0} stroke="var(--ink)" strokeWidth={1.2} />
                <Tooltip
                  contentStyle={tooltipStyle}
                  cursor={{ fill: "var(--mustard-tint)", fillOpacity: 0.45 }}
                  formatter={(v: number, n) => [
                    fmt(Math.abs(v), c),
                    n === "income" ? "הכנסה" : n === "expense" ? "הוצאה" : "נטו",
                  ]}
                />
                <Bar
                  isAnimationActive={intro}
                  dataKey="income"
                  stackId="a"
                  fill="var(--green-tint)"
                  shape={(p: unknown) => <InkBar {...(p as object)} />}
                  maxBarSize={16}
                />
                <Bar
                  isAnimationActive={intro}
                  dataKey="expense"
                  stackId="a"
                  fill="var(--vermilion)"
                  shape={(p: unknown) => <InkBar {...(p as object)} />}
                  maxBarSize={16}
                />
                <Line
                  isAnimationActive={intro}
                  type="monotone"
                  dataKey="net"
                  stroke="var(--ink)"
                  strokeWidth={1.8}
                  dot={{ r: 2.4, fill: "var(--mustard)", stroke: "var(--ink)", strokeWidth: 1 }}
                  activeDot={{
                    r: 4,
                    fill: "var(--mustard)",
                    stroke: "var(--ink)",
                    strokeWidth: 1.4,
                  }}
                />
              </ComposedChart>
            </ChartBox>
          </div>
        ) : (
          <Empty />
        )}
        <div className="mt-3 flex items-center justify-center gap-4 text-[11px] font-semibold text-muted-foreground">
          <InkKey fill="var(--green-tint)" label="הכנסות" />
          <InkKey fill="var(--vermilion)" label="הוצאות" />
          <InkKey fill="var(--mustard)" label="נטו" line />
        </div>
      </CardContent>
    </Card>
  );
}

/** מד רווחיות – כמה מכל שקל נשאר בכיס */
export function ProfitabilityGauge({ data }: { data: AppData }) {
  const intro = useChartIntro("profitability");
  const c = data.settings.currency;
  const now = new Date();
  const { from, to } = monthRange(now.getFullYear(), now.getMonth());
  const inc = filterByRange(data.incomes, from, to);
  const exp = filterByRange(data.expenses, from, to);
  const income = sumIncomes(inc);
  const costs = totalCosts(
    inc,
    exp,
    data.vehicle,
    data.settings,
    filterByRange(data.trips ?? [], from, to),
  );
  const pct =
    income > 0 ? Math.max(0, Math.min(100, Math.round(((income - costs) / income) * 100))) : 0;
  const tone =
    income <= 0
      ? "var(--ink)"
      : pct >= 65
        ? "var(--success)"
        : pct >= 45
          ? "var(--warning)"
          : "var(--destructive)";
  const msg =
    income <= 0
      ? "עוד אין הכנסות החודש"
      : pct >= 65
        ? "רווחיות מצוינת"
        : pct >= 45
          ? "רווחיות סבירה — כדאי לצמצם הוצאות"
          : "רווחיות נמוכה — בדוק דלק ועמלות";

  return (
    <Card>
      <CardContent className="flex items-center gap-4 p-4">
        <div className="relative h-28 w-28 shrink-0">
          <ChartBox id="profitability">
            <RadialBarChart
              innerRadius="72%"
              outerRadius="100%"
              data={[{ value: pct }]}
              startAngle={90}
              endAngle={-270}
            >
              <PolarAngleAxis type="number" domain={[0, 100]} tick={false} />
              <RadialBar
                isAnimationActive={intro}
                dataKey="value"
                cornerRadius={12}
                fill={tone}
                stroke="var(--ink)"
                strokeWidth={1.2}
                background={{
                  fill: "var(--paper-shade)",
                  stroke: "var(--ink)",
                  strokeWidth: 1,
                  strokeOpacity: 0.35,
                }}
              />
            </RadialBarChart>
          </ChartBox>
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <span className="num font-display text-xl font-extrabold" style={{ color: tone }}>
              {pct}%
            </span>
          </div>
        </div>
        <div className="min-w-0">
          <h3 className="flex items-center gap-1.5 text-sm font-semibold">
            <Gauge className="h-4 w-4 text-primary" />
            רווחיות החודש
          </h3>
          <p className="mt-1 text-xs text-muted-foreground leading-snug">{msg}</p>
          <p className="mt-1.5 text-xs">
            מתוך <span className="num font-semibold">{fmt(income, c)}</span> הכנסות · עלויות{" "}
            <span className="num font-semibold text-destructive">{fmt(costs, c)}</span>
          </p>
        </div>
      </CardContent>
    </Card>
  );
}

function Empty() {
  return (
    <div className="flex h-32 flex-col items-center justify-center gap-1 rounded-xl bg-muted/40 text-center">
      <p className="text-sm font-medium">אין עדיין מספיק נתונים</p>
      <p className="text-xs text-muted-foreground">הוסף רשומות והגרף יתמלא</p>
    </div>
  );
}
