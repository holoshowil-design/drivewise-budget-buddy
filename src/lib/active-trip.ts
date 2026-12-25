import type { StopReason, StopSeconds } from "@/lib/trip-stops";

/** Shared state for the currently running GPS trip (kept in localStorage). */
export const ACTIVE_KEY = "driver-active-trip";
export const ACTIVE_EVENT = "driver-active-trip-changed";

export type ActiveTrip = {
  startedAt: number; // epoch ms
  date: string;
  time: string;
  km: number;
  waitSeconds?: number;
  lastMoveAt?: number; // epoch ms of last real movement
  waitSnoozeUntil?: number; // don't ask about waiting before this time
  forgotSnoozeUntil?: number; // don't ask "forgot to end?" before this time
  pausedAt?: number; // epoch ms the end form opened; GPS is paused until it closes
  /**
   * "between": measuring the drive between work trips; "private": the driver's own
   * drive (km and fuel only); missing means a work trip.
   */
  kind?: "work" | "between" | "private";
  /** Seconds stood with the engine on, and when standing time was last counted. */
  idleSeconds?: number;
  standCountedAt?: number;
  /** The driver said the engine is on or off (at = when); moving again clears it. */
  engine?: { on: boolean; at: number };
  /**
   * Started by itself when driving was detected: true until the driver says it is a
   * work trip, then false (still known as detected).
   */
  auto?: boolean;
  /** The stop running now (km = the trip's km when it started). */
  stop?: { reason: StopReason; at: number; km: number };
  /** Finished stops, seconds per reason (waiting goes to waitSeconds). */
  stops?: StopSeconds;
  last?: { lat: number; lon: number; t: number; acc?: number }; // acc = accuracy in meters
  /** The route so far, for the trips map (see trip-path.ts). */
  path?: [number, number][];
};

export function readActive(): ActiveTrip | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(ACTIVE_KEY);
    return raw ? (JSON.parse(raw) as ActiveTrip) : null;
  } catch {
    return null;
  }
}

/** A full phone must not stop the measuring: the drawn route goes before the km and the time. */
function storeActive(t: ActiveTrip) {
  try {
    localStorage.setItem(ACTIVE_KEY, JSON.stringify(t));
  } catch {
    try {
      localStorage.setItem(ACTIVE_KEY, JSON.stringify({ ...t, path: undefined }));
    } catch {
      /* no room at all: the last stored state stays */
    }
  }
}

export function writeActive(t: ActiveTrip | null) {
  if (typeof window === "undefined") return;
  if (t) storeActive(t);
  else localStorage.removeItem(ACTIVE_KEY);
  window.dispatchEvent(new Event(ACTIVE_EVENT));
}

/**
 * Whether the driver is driving right now, for things that stay quiet while driving
 * (films, sounds). A work trip counts as driving until it ends. A between-trips
 * measurement runs all day, so it only counts while the car actually moves; one that has
 * not measured any movement yet (it starts when a trip is saved, at the customer's door)
 * is a parked car.
 */
export function isDrivingNow(trip: ActiveTrip | null, now = Date.now()) {
  if (!trip) return false;
  if (trip.kind !== "between" && trip.kind !== "private") return true;
  if (trip.km <= 0) return false;
  return now - (trip.lastMoveAt ?? trip.startedAt) < 60_000;
}

/** Great-circle distance between two coordinates, in kilometers. */
export function haversine(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLon = ((b.lon - a.lon) * Math.PI) / 180;
  const la1 = (a.lat * Math.PI) / 180;
  const la2 = (b.lat * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Shows a system notification when the app tab is hidden (best effort). */
export function notifyIfHidden(title: string, body: string) {
  if (typeof document === "undefined" || typeof Notification === "undefined") return;
  if (document.visibilityState === "visible") return;
  if (Notification.permission !== "granted") return;
  try {
    new Notification(title, { body, icon: "/icon-192.png", tag: "driver-trip" });
  } catch {
    /* some mobile browsers only allow notifications through a service worker */
  }
}

export function requestNotifyPermission() {
  if (typeof Notification === "undefined") return;
  if (Notification.permission === "default") Notification.requestPermission().catch(() => {});
}
