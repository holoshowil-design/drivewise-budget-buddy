import { useSyncExternalStore } from "react";
import { toast } from "sonner";
import { openAccountData } from "./account-data";
import { fetchCloudData, writeCloudData } from "./cloud";
import { load, save } from "./store";
import { createSyncEngine, type SyncEngine, type SyncState } from "./sync";

let engine: SyncEngine | null = null;
let blockedWarned = false;

function open(userId: string) {
  const result = openAccountData(userId);
  if (result === "switched") {
    toast.info("נכנסת לחשבון אחר. הנתונים של החשבון הקודם שמורים בטלפון ויחזרו כשתתחבר אליו שוב.", {
      duration: 10000,
    });
  }
  if (result === "blocked" && !blockedWarned) {
    blockedWarned = true;
    toast.error(
      "אין מקום פנוי בטלפון כדי להפריד בין שני החשבונות, ולכן הסנכרון עצור. פנה מקום או חזור לחשבון הקודם.",
      { duration: 15000 },
    );
  }
  return result !== "blocked";
}

/** The app-wide sync engine, wired to Supabase and localStorage. */
export function getSyncEngine() {
  engine ??= createSyncEngine(
    { read: fetchCloudData, write: writeCloudData },
    { load, save: (d) => save(d, { fromCloud: true }), open },
  );
  return engine;
}

const OFF: SyncState = { status: "off" };

/** Live sync status for the UI ("נשמר לפני 2 דק׳" / "ממתין לסנכרון"). */
export function useSyncState(): SyncState {
  return useSyncExternalStore(
    (cb) => getSyncEngine().subscribe(cb),
    () => getSyncEngine().getState(),
    () => OFF,
  );
}
