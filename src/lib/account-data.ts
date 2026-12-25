import { ACTIVE_KEY, readActive, writeActive } from "./active-trip";
import { betweenToTrip } from "./between-trip";
import { discardLocal, emptyData, load, save, type AppData } from "./store";
import { mergeWithMeta, normalizeMeta, stampChanges } from "./sync-meta";

/**
 * Whose data the phone holds. The local copy belongs to one account; before, signing in
 * with another one merged both into the new account's cloud copy.
 */
const OWNER_KEY = "driver-data-owner";
const keptKey = (userId: string) => `driver-app-v1-account-${userId}`;

export function dataOwner(): string | null {
  try {
    return localStorage.getItem(OWNER_KEY);
  } catch {
    return null;
  }
}

/** A measurement running during the switch was driven by the account that is leaving. */
function closeRunningTrip(data: AppData): AppData {
  const cur = readActive();
  if (!cur) return data;
  const now = Date.now();
  const ended = betweenToTrip(cur, cur.pausedAt ?? now, now);
  if (!ended) return data;
  const { kind, ...rest } = ended;
  const isWork = !cur.kind || cur.kind === "work";
  const trip = {
    ...rest,
    ...(isWork ? {} : { kind }),
    ...(cur.stops ? { stops: cur.stops } : {}),
    id: crypto.randomUUID(),
  };
  return stampChanges(data, { ...data, trips: [...data.trips, trip] });
}

/** The copy put aside for this account, if it was used on this phone before. */
function takeKept(userId: string): AppData | null {
  const raw = localStorage.getItem(keptKey(userId));
  if (!raw) return null;
  try {
    return normalizeMeta({ ...emptyData(), ...(JSON.parse(raw) as AppData) });
  } catch {
    return null;
  }
}

export type OpenResult = "same" | "claimed" | "switched" | "blocked";

/**
 * Makes the local data the signed-in account's, before anything is synced:
 * - data that never belonged to an account (entered before signing up) is taken as is;
 * - another account's data is put aside whole, with changes that never reached the cloud,
 *   and comes back when that account signs in again;
 * - when there is no room to put it aside nothing is touched ("blocked"), and the caller
 *   must not sync.
 */
export function openAccountData(userId: string): OpenResult {
  if (typeof window === "undefined") return "same";
  const owner = dataOwner();
  if (owner === userId) return "same";
  try {
    if (!owner) {
      localStorage.setItem(OWNER_KEY, userId);
      return "claimed";
    }
    localStorage.setItem(keptKey(owner), JSON.stringify(closeRunningTrip(load())));
  } catch {
    // Not even room for the owner mark: unowned data stays usable, an owned copy is not mixed.
    return owner ? "blocked" : "claimed";
  }
  if (localStorage.getItem(ACTIVE_KEY)) writeActive(null);
  discardLocal();
  localStorage.setItem(OWNER_KEY, userId);
  const kept = takeKept(userId);
  save(kept ? mergeWithMeta(emptyData(), kept) : emptyData(), { fromCloud: true });
  if (kept) localStorage.removeItem(keptKey(userId));
  return "switched";
}
