import { useEffect, useState } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { ChevronLeft, Flag } from "lucide-react";
import { ACTIVE_EVENT, readActive } from "@/lib/active-trip";
import { needsEnding } from "@/lib/gps";

const hhmm = (ms: number) =>
  new Date(ms).toLocaleTimeString("he-IL", { hour: "2-digit", minute: "2-digit", hour12: false });

/**
 * "The trip is still running, no movement since 14:20", on every screen but the trip's own,
 * which asks in full. A forgotten trip keeps adding hours and lowers the profit per hour.
 */
export function ForgottenTripBar() {
  const onTrip = useRouterState({ select: (s) => s.location.pathname.startsWith("/trip") });
  const [since, setSince] = useState<number | null>(null);

  useEffect(() => {
    const check = () => {
      const trip = readActive();
      setSince(needsEnding(trip, Date.now()) ? (trip!.lastMoveAt ?? trip!.startedAt) : null);
    };
    check();
    const timer = window.setInterval(check, 30_000);
    window.addEventListener(ACTIVE_EVENT, check);
    window.addEventListener("storage", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener(ACTIVE_EVENT, check);
      window.removeEventListener("storage", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);

  if (since === null || onTrip) return null;
  return (
    <div
      role="status"
      className="fixed inset-x-0 top-0 z-[62] px-3 pt-[calc(0.5rem+env(safe-area-inset-top,0px))]"
    >
      <Link
        to="/trip"
        className="mx-auto flex min-h-12 max-w-md items-center gap-2 rounded-2xl border-2 border-foreground bg-card px-3 py-2 text-sm font-bold shadow-xl"
      >
        <Flag className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
        <span className="flex-1">
          הנסיעה עדיין פתוחה · אין תנועה מ-<span className="num">{hhmm(since)}</span>
        </span>
        <span className="flex shrink-0 items-center gap-0.5 text-primary">
          לסיום
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        </span>
      </Link>
    </div>
  );
}
