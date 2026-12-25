import { createFileRoute } from "@tanstack/react-router";
import {
  Target as TargetIcon,
  Car as CarIcon,
  Radar as RadarIcon,
  Cloud as CloudIcon,
  HardDrive as HardDriveIcon,
  AlertTriangle as AlertTriangleIcon,
} from "lucide-react";
import { FoldCard } from "@/components/FoldCard";
import { useState, useEffect } from "react";
import { todayISO, useAppData, type VehicleType } from "@/lib/store";
import { exportFile } from "@/lib/export-file";
import { PageHeader } from "@/components/PageHeader";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { Trash2, RefreshCw, CloudCheck, LogOut, LogIn, Download, Upload } from "lucide-react";
import { useAuthUser } from "@/hooks/use-auth";
import { useServerFn } from "@tanstack/react-start";
import { getOnlineFuelPrice } from "@/lib/fuel-price.functions";
import { FuelPriceHistoryCard } from "@/components/FuelPriceHistoryCard";
import { AppPasswordCard } from "@/components/AppPasswordCard";
import { SoundSettingsCard } from "@/components/SoundSettingsCard";
import { AppUpdateCard } from "@/components/AppUpdateCard";
import { parseBackup, planRestore, applyRestore } from "@/lib/backup";
import { NumberField } from "@/components/NumberField";
import { parseNumber } from "@/lib/number";
import { checkNumber } from "@/lib/validate";
import { hasBackgroundTracking } from "@/lib/location";
import { EngineSettings } from "@/components/EngineSettings";

type NumText = {
  dailyGoal: string;
  fixedMonthlyExpenses: string;
  workDaysPerMonth: string;
  defaultCommissionPct: string;
  consumption: string;
  fuelPrice: string;
};

export const Route = createFileRoute("/settings")({
  head: () => ({
    meta: [
      { title: "הגדרות - דרייבר" },
      { name: "description", content: "הגדרות, יעדים ופרטי רכב." },
      { property: "og:title", content: "הגדרות - דרייבר" },
      { property: "og:description", content: "הגדרות, יעדים ופרטי רכב." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SettingsPage,
});

function SettingsPage() {
  const { data, ready, updateSettings, updateVehicle, recordFuelPriceChange, update } =
    useAppData();
  const [s, setS] = useState(data.settings);
  const [v, setV] = useState(data.vehicle);
  const [loadingPrice, setLoadingPrice] = useState(false);
  const fetchPrice = useServerFn(getOnlineFuelPrice);
  const [origFuelPrice, setOrigFuelPrice] = useState(data.settings.fuelPrice);
  const [origConsumption, setOrigConsumption] = useState(data.vehicle.consumption);
  // Numeric fields are edited as text ("7." / "7,45") and parsed only on save.
  const toText = (st: typeof data.settings, ve: typeof data.vehicle): NumText => ({
    dailyGoal: String(st.dailyGoal),
    fixedMonthlyExpenses: String(st.fixedMonthlyExpenses),
    workDaysPerMonth: String(st.workDaysPerMonth),
    defaultCommissionPct: String(st.defaultCommissionPct),
    consumption: String(ve.consumption),
    fuelPrice: String(st.fuelPrice),
  });
  const [t, setT] = useState<NumText>(() => toText(data.settings, data.vehicle));
  const [showErrors, setShowErrors] = useState<{ goals?: boolean; vehicle?: boolean }>({});
  const setNum = (patch: Partial<NumText>) => setT((x) => ({ ...x, ...patch }));
  const goalErrors = {
    dailyGoal: checkNumber(t.dailyGoal, { required: true, min: 0 }),
    fixedMonthlyExpenses: checkNumber(t.fixedMonthlyExpenses, { required: true, min: 0 }),
    workDaysPerMonth: checkNumber(t.workDaysPerMonth, { required: true, min: 1, max: 31 }),
    defaultCommissionPct: checkNumber(t.defaultCommissionPct, { required: true, min: 0, max: 100 }),
  };
  const vehicleErrors = {
    consumption: checkNumber(t.consumption, { required: true, positive: true, max: 100 }),
    fuelPrice: checkNumber(t.fuelPrice, { required: true, positive: true, max: 50 }),
  };
  const gErr = (k: keyof typeof goalErrors) => (showErrors.goals ? goalErrors[k] : undefined);
  const vErr = (k: keyof typeof vehicleErrors) =>
    showErrors.vehicle ? vehicleErrors[k] : undefined;

  // Refill the form only when a value it shows was changed elsewhere (another device, the
  // online price). Flipping a switch on this page must not wipe a number being typed.
  const savedKey = JSON.stringify([toText(data.settings, data.vehicle), data.vehicle]);
  useEffect(() => {
    if (ready) {
      setS(data.settings);
      setV(data.vehicle);
      setT(toText(data.settings, data.vehicle));
      setOrigFuelPrice(data.settings.fuelPrice);
      setOrigConsumption(data.vehicle.consumption);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- toText is a pure helper
  }, [ready, savedKey]);

  const syncFuelPrice = async () => {
    setLoadingPrice(true);
    try {
      const res = await fetchPrice();
      if (res.ok) {
        const stamp = new Date().toISOString();
        // Only the price: a consumption still being typed is saved with "שמור רכב".
        recordFuelPriceChange(res.price, data.vehicle.consumption);
        updateSettings({ fuelPriceUpdatedAt: stamp });
        setNum({ fuelPrice: String(res.price) });
        setOrigFuelPrice(res.price);
        toast.success(`מחיר עודכן: ₪${res.price} לליטר — יחול מהיום ואילך`);
      } else {
        toast.error(res.error || "לא הצלחתי לעדכן מחיר");
      }
    } catch {
      toast.error("לא הצלחתי לעדכן מחיר");
    } finally {
      setLoadingPrice(false);
    }
  };

  const saveSettings = () => {
    if (Object.values(goalErrors).some(Boolean)) {
      setShowErrors((x) => ({ ...x, goals: true }));
      return toast.error("יש שדה שצריך לתקן");
    }
    setShowErrors((x) => ({ ...x, goals: false }));
    updateSettings({
      dailyGoal: parseNumber(t.dailyGoal)!,
      fixedMonthlyExpenses: parseNumber(t.fixedMonthlyExpenses)!,
      workDaysPerMonth: parseNumber(t.workDaysPerMonth)!,
      defaultCommissionPct: parseNumber(t.defaultCommissionPct)!,
      // fuelPrice is saved only through the price history ("שמור רכב").
      currency: s.currency || "₪",
    });
    toast.success("הגדרות נשמרו");
  };

  const saveVehicle = () => {
    if (Object.values(vehicleErrors).some(Boolean)) {
      setShowErrors((x) => ({ ...x, vehicle: true }));
      return toast.error("יש שדה שצריך לתקן");
    }
    setShowErrors((x) => ({ ...x, vehicle: false }));
    const newConsumption = parseNumber(t.consumption)!;
    const newPrice = parseNumber(t.fuelPrice)!;
    updateVehicle({ make: v.make, model: v.model, year: v.year, plate: v.plate, type: v.type });
    if (newConsumption !== origConsumption || newPrice !== origFuelPrice) {
      recordFuelPriceChange(newPrice, newConsumption);
      setOrigConsumption(newConsumption);
      setOrigFuelPrice(newPrice);
    }
    toast.success("פרטי רכב נשמרו");
  };

  const resetAll = () => {
    if (
      !confirm(
        `למחוק ${data.incomes.length} הכנסות, ${data.expenses.length} הוצאות ו-${data.trips.length} נסיעות, גם מהענן? אי אפשר לבטל. כדאי לייצא גיבוי קודם.`,
      )
    )
      return;
    update((d) => ({
      incomes: [],
      expenses: [],
      trips: [],
      vehicle: d.vehicle,
      settings: d.settings,
    }));
    toast.success("כל הנתונים נמחקו");
  };

  if (!ready) return null;

  return (
    <div className="mx-auto max-w-xl">
      <PageHeader
        title="הגדרות"
        subtitle="יעדים, רכב, ונתונים"
        scene={{
          mood: "smirk",
          prop: "wrench",
          line: "המוסך פתוח. מכוונים את המכונה",
          taxi: "tired",
          backdrop: "garage",
        }}
      />

      <div className="px-4 space-y-4">
        <AccountCard />

        <FoldCard
          title="יעדים ותקציב"
          icon={TargetIcon}
          hint={`יעד ${s.dailyGoal} ₪ ליום · הוצאות קבועות ${s.fixedMonthlyExpenses} ₪`}
        >
          <Field label="יעד רווח יומי (₪)">
            <NumberField
              value={t.dailyGoal}
              onValueChange={(dailyGoal) => setNum({ dailyGoal })}
              error={gErr("dailyGoal")}
            />
          </Field>
          <Field label="הוצאות קבועות חודשיות (ביטוח, רישוי, ליסינג וכו׳)">
            <NumberField
              value={t.fixedMonthlyExpenses}
              onValueChange={(fixedMonthlyExpenses) => setNum({ fixedMonthlyExpenses })}
              error={gErr("fixedMonthlyExpenses")}
            />
          </Field>
          <Field label="ימי עבודה בחודש (ממוצע)">
            <NumberField
              value={t.workDaysPerMonth}
              onValueChange={(workDaysPerMonth) => setNum({ workDaysPerMonth })}
              error={gErr("workDaysPerMonth")}
            />
          </Field>
          <Field label="עמלת חברה ברירת מחדל (%)">
            <NumberField
              value={t.defaultCommissionPct}
              onValueChange={(defaultCommissionPct) => setNum({ defaultCommissionPct })}
              error={gErr("defaultCommissionPct")}
            />
          </Field>
          <Button onClick={saveSettings} className="w-full">
            שמור
          </Button>
        </FoldCard>

        <FoldCard
          title="הרכב שלי"
          icon={CarIcon}
          hint={[
            [data.vehicle.make, data.vehicle.model].filter(Boolean).join(" "),
            `${data.vehicle.consumption} ק״מ ל${data.vehicle.type === "electric" ? "-kWh" : "ליטר"}`,
            `${s.fuelPrice} ₪`,
          ]
            .filter(Boolean)
            .join(" · ")}
        >
          <div className="grid grid-cols-2 gap-3">
            <Field label="יצרן">
              <Input value={v.make} onChange={(e) => setV({ ...v, make: e.target.value })} />
            </Field>
            <Field label="דגם">
              <Input value={v.model} onChange={(e) => setV({ ...v, model: e.target.value })} />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="שנה">
              <Input value={v.year} onChange={(e) => setV({ ...v, year: e.target.value })} />
            </Field>
            <Field label="מספר רישוי">
              <Input value={v.plate} onChange={(e) => setV({ ...v, plate: e.target.value })} />
            </Field>
          </div>
          <Field label="סוג רכב">
            <Select
              dir="rtl"
              value={v.type}
              onValueChange={(val) => setV({ ...v, type: val as VehicleType })}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="petrol">בנזין / סולר</SelectItem>
                <SelectItem value="hybrid">היברידי</SelectItem>
                <SelectItem value="electric">חשמלי</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={v.type === "electric" ? "צריכה (ק״מ ל-kWh)" : "צריכה (ק״מ לליטר)"}>
              <NumberField
                value={t.consumption}
                onValueChange={(consumption) => setNum({ consumption })}
                error={vErr("consumption")}
              />
            </Field>
            <Field label={v.type === "electric" ? "מחיר kWh (₪)" : "מחיר ליטר (₪)"}>
              <NumberField
                value={t.fuelPrice}
                onValueChange={(fuelPrice) => setNum({ fuelPrice })}
                error={vErr("fuelPrice")}
              />
            </Field>
          </div>
          {v.type !== "electric" && (
            <Button
              variant="outline"
              className="w-full"
              disabled={loadingPrice}
              onClick={syncFuelPrice}
            >
              <RefreshCw className={`h-4 w-4 ml-1 ${loadingPrice ? "animate-spin" : ""}`} />
              {loadingPrice ? "מעדכן..." : "עדכן מחיר דלק אונליין (95)"}
            </Button>
          )}
          <p className="text-xs text-muted-foreground">
            שינוי מחיר או צריכה נרשם עם התאריך והשעה המדויקת ויחול רק מאותו רגע והלאה — רשומות
            שהוזנו קודם ישמרו את המחיר והצריכה שהיו תקפים אז. המחיר האונליין הוא המחיר המרבי לצרכן
            בשירות עצמי.
            {data.settings.fuelPriceUpdatedAt &&
              ` עודכן לאחרונה: ${new Date(data.settings.fuelPriceUpdatedAt).toLocaleString("he-IL", { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" })}.`}
          </p>

          <Button onClick={saveVehicle} className="w-full">
            שמור רכב
          </Button>
        </FoldCard>

        <FuelPriceHistoryCard />

        <BackupCard />

        <FoldCard
          title="זיהוי נסיעות, עצירות ומנוע"
          icon={RadarIcon}
          hint={data.settings.autoDetectTrip ? "מזהה נסיעות לבד" : "מדידה ידנית"}
        >
          <div className="flex items-center justify-between gap-3">
            <div>
              <Label htmlFor="auto-detect">התחל למדוד לבד כשמזוהה נסיעה</Label>
              <p className="text-xs text-muted-foreground">
                אם שכחת ללחוץ, המדידה מתחילה מרגע שהרכב זז, ובסוף נשאל אם זו הייתה נסיעת עבודה
              </p>
            </div>
            <Switch
              id="auto-detect"
              checked={data.settings.autoDetectTrip === true}
              onCheckedChange={(v) => {
                updateSettings({ autoDetectTrip: v });
                // Turning it on is the explicit moment to ask for location.
                if (v)
                  navigator.geolocation?.getCurrentPosition(
                    () => {},
                    () => {},
                  );
              }}
            />
          </div>
          {hasBackgroundTracking() && data.settings.autoDetectTrip === true && (
            <div className="flex items-center justify-between gap-3">
              <div>
                <Label htmlFor="detect-background">זהה גם כשהאפליקציה סגורה</Label>
                <p className="text-xs text-muted-foreground">
                  מציג התראה קבועה למעלה ומשתמש קצת יותר בסוללה
                </p>
              </div>
              <Switch
                id="detect-background"
                checked={data.settings.detectInBackground === true}
                onCheckedChange={(v) => updateSettings({ detectInBackground: v })}
              />
            </div>
          )}
          <div className="flex items-center justify-between gap-3">
            <div>
              <Label htmlFor="track-between">מדוד גם בין נסיעות</Label>
              <p className="text-xs text-muted-foreground">
                אחרי סיום נסיעה הזמן והק״מ ממשיכים להימדד עד הנסיעה הבאה או עד "סיימתי לעבוד" (לא
                נחשב נסיעת עבודה)
              </p>
            </div>
            <Switch
              id="track-between"
              checked={data.settings.trackBetween !== false}
              onCheckedChange={(v) => updateSettings({ trackBetween: v })}
            />
          </div>
          <div className="flex items-center justify-between gap-3">
            <div>
              <Label htmlFor="ask-wait">שאל על המתנה</Label>
              <p className="text-xs text-muted-foreground">אחרי 4 דקות עמידה במקום בזמן נסיעה</p>
            </div>
            <Switch
              id="ask-wait"
              checked={data.settings.askWaiting !== false}
              onCheckedChange={(v) => updateSettings({ askWaiting: v })}
            />
          </div>
          <EngineSettings />
        </FoldCard>

        <SoundSettingsCard />

        <AppUpdateCard />

        <FoldCard title="אזור מסוכן" icon={AlertTriangleIcon} tone="danger" hint="מחיקת כל הנתונים">
          <p className="text-xs text-muted-foreground">
            מחיקה של כל ההכנסות, ההוצאות והנסיעות. הגדרות ופרטי רכב יישמרו.
          </p>
          <Button variant="destructive" onClick={resetAll} className="w-full">
            <Trash2 className="h-4 w-4 ml-1" />
            מחק את כל הנתונים
          </Button>
          <div className="text-xs text-muted-foreground text-center pt-2">
            {data.incomes.length} הכנסות · {data.expenses.length} הוצאות · {data.trips.length}{" "}
            נסיעות
          </div>
        </FoldCard>
      </div>
    </div>
  );
}

function AccountCard() {
  const { user, loading } = useAuthUser();
  if (loading) return null;

  const meta = (user?.user_metadata ?? {}) as Record<string, string>;
  const name = meta.full_name || meta.name || "";
  const avatar = meta.avatar_url || meta.picture || "";
  const provider = (user?.app_metadata?.provider as string) || "email";
  const providerLabel = provider === "google" ? "חשבון Google" : "אימייל וסיסמה";

  return (
    <FoldCard
      title="חשבון וגיבוי בענן"
      icon={CloudIcon}
      defaultOpen={!user}
      hint={user ? (user.email ?? "מחובר") : "לא מחובר: הנתונים רק בטלפון הזה"}
    >
      {user ? (
        <>
          <div className="flex items-center gap-3 rounded-xl border bg-muted/40 p-3">
            {avatar ? (
              <img
                src={avatar}
                alt={name || "תמונת פרופיל"}
                className="h-11 w-11 rounded-full object-cover"
              />
            ) : (
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-primary/10 text-base font-bold text-primary">
                {(name || user.email || "?").slice(0, 1).toUpperCase()}
              </span>
            )}
            <div className="min-w-0 flex-1">
              {name && <div className="truncate text-sm font-semibold">{name}</div>}
              <div dir="ltr" className="truncate text-right text-xs text-muted-foreground">
                {user.email}
              </div>
              <div className="mt-1 inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">
                <CloudCheck className="h-3 w-3" /> מחובר · {providerLabel}
              </div>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            כל שינוי נשמר אוטומטית בענן בדיוק כפי שהוא מוצג באפליקציה, וזמין בכל מכשיר שתתחבר בו
            לאותו חשבון.
          </p>
          {user.email && <AppPasswordCard email={user.email} />}
          <Button
            variant="outline"
            className="w-full"
            onClick={async () => {
              const { supabase } = await import("@/integrations/supabase/client");
              await supabase.auth.signOut();
              toast.success("התנתקת");
            }}
          >
            <LogOut className="h-4 w-4 ml-1" />
            התנתק
          </Button>
        </>
      ) : (
        <>
          <p className="text-xs text-muted-foreground">
            כרגע הנתונים שמורים רק בטלפון הזה. התחבר כדי לגבות אותם בענן ולראות אותם בכל מכשיר.
          </p>
          <Button className="w-full" onClick={() => navigateToAuth()}>
            <LogIn className="h-4 w-4 ml-1" />
            התחבר / הרשמה
          </Button>
        </>
      )}
    </FoldCard>
  );
}

function navigateToAuth() {
  window.location.href = "/auth";
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <Label className="block space-y-1.5 font-normal">
      <span className="block text-xs text-muted-foreground font-medium">{label}</span>
      {children}
    </Label>
  );
}

/** Local backup: export the whole dataset to a JSON file and restore it later. */
function BackupCard() {
  const { data, update } = useAppData();
  const inputId = "restore-file";

  const exportJson = async () => {
    // exportFile also works in the installed app, where a plain download does nothing.
    const result = await exportFile(
      new File([JSON.stringify(data)], `driver-backup-${todayISO()}.json`, {
        type: "application/json",
      }),
    );
    if (result === "failed")
      toast.error("הגיבוי לא נשמר: צריך את הגרסה החדשה של האפליקציה, או לייצא מהדפדפן.");
    else if (result === "downloaded") toast.success("קובץ גיבוי נוצר");
  };

  const importJson = async (file: File) => {
    let backup;
    try {
      backup = parseBackup(JSON.parse(await file.text()));
    } catch {
      backup = null;
    }
    if (!backup) {
      toast.error("קובץ לא תקין: זה לא נראה כמו גיבוי של דרייבר");
      return;
    }
    const plan = planRestore(data, backup);
    if (plan.total === 0) {
      toast.info("כל הרשומות שבקובץ כבר קיימות. לא נוסף דבר.");
      return;
    }
    const restored = backup;
    toast(
      `בקובץ ${plan.incomes} הכנסות, ${plan.expenses} הוצאות ו-${plan.trips} נסיעות שאינן כאן`,
      {
        description: "השחזור מוסיף אותן ולא מוחק רשומות קיימות.",
        duration: 15000,
        action: {
          label: "שחזר",
          onClick: () => {
            update((d) => applyRestore(d, restored));
            toast.success("הגיבוי שוחזר ומוזג עם הנתונים הקיימים");
          },
        },
      },
    );
  };

  return (
    <FoldCard title="גיבוי מקומי" icon={HardDriveIcon} hint="ייצוא ושחזור מקובץ">
      <p className="text-xs text-muted-foreground">
        שמור עותק של כל הנתונים כקובץ, ושחזר אותו בכל זמן. השחזור מוסיף רשומות חסרות (הכנסות, הוצאות
        ונסיעות) ולא מוחק או משנה רשומות קיימות.
      </p>
      <div className="grid grid-cols-2 gap-3">
        <Button variant="outline" onClick={() => void exportJson()}>
          <Download className="h-4 w-4 ml-1" />
          ייצוא גיבוי
        </Button>
        <Button variant="outline" onClick={() => document.getElementById(inputId)?.click()}>
          <Upload className="h-4 w-4 ml-1" />
          שחזור מקובץ
        </Button>
      </div>
      <input
        id={inputId}
        type="file"
        accept="application/json"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void importJson(f);
          e.target.value = "";
        }}
      />
    </FoldCard>
  );
}
