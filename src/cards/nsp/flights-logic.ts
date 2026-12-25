import type { ActionConfig } from "../../shared/actions";
import { fmtNum } from "../../shared/format";
import type { HassEntity, HomeAssistant } from "../../shared/types";
import { healthOf, kumaIndex, lasted, monitorOf, percent, type Health, type KumaIndex } from "../services/logic";

// Reads the HomeLab integration's Aircraft sensor (github.com/themistoapp/ha-halo-homelab).

export const EXTRAS = { closest: "Closest", highest: "Highest", fastest: "Fastest", military: "Military", helicopters: "Helicopters", common: "Commonest", busiest: "Busiest hour", new_types: "New types today", record: "Record", best: "Best range", messages: "Messages", signal: "Signal", noise: "Noise", snr: "Signal over noise", peak: "Peak signal", strong: "Too strong", gain: "Gain", ppm: "Tuning error", cpu: "Processor", dropped: "Dropped samples", positions: "Positions", located: "Located", range: "Range now", furthest: "Furthest", since: "Running for" } as const;
export type Extra = keyof typeof EXTRAS;
/** What the card shows until you choose: how well it hears, then how hard it is working. */
export const DEFAULT_STATS: Extra[] = ["signal", "noise", "gain", "strong", "messages", "range", "furthest", "cpu"];
export type DistanceUnit = "mi" | "km" | "nm";
export interface NspFlightsConfig {
  type: string;
  entity: string;
  name?: string;
  distance?: DistanceUnit;
  /** Aircraft in each of the last 24 hours (default on). */
  graph?: boolean;
  /** The figures underneath, in this order (default DEFAULT_STATS). */
  show?: Extra[];
  /** Uptime Kuma monitors to list along the bottom, such as the feeders. */
  services?: string[];
  tap_action?: ActionConfig;
}
interface RawPlane { hex?: string; flight?: string; reg?: string; emergency?: string; squawk?: string }
export interface Stat { label: string; value: string; unit: string; who: string }
export interface Line { name: string; health: Health; text: string; entity?: string }
export interface FlightsView {
  heard?: number; seen?: string; stale?: string; running?: string;
  hours: (number | undefined)[]; stats: Stat[]; alerts: string[]; lines: Line[];
}

const PER_NM: Record<DistanceUnit, number> = { mi: 1.150779, km: 1.852, nm: 1 };
const SQUAWKS: Record<string, string> = { "7500": "Hijack code", "7600": "Radio failure", "7700": "Emergency" };
const alertOf = (p: RawPlane) => SQUAWKS[p.squawk ?? ""] ?? (p.emergency && !["none", "reserved"].includes(p.emergency) ? "Emergency" : "");

/** Kept per registry, which only changes when a device or entity does. */
const cache = new WeakMap<object, { devices: unknown; ix: KumaIndex }>();
export function kumaOf(hass: HomeAssistant): KumaIndex {
  if (!hass.entities) return { byName: new Map(), byStatus: new Map() };
  const hit = cache.get(hass.entities);
  if (hit && hit.devices === hass.devices) return hit.ix;
  const ix = kumaIndex(hass);
  cache.set(hass.entities, { devices: hass.devices, ix });
  return ix;
}

export const flightsWatched = (hass: HomeAssistant, cfg: NspFlightsConfig) =>
  [cfg.entity, ...(cfg.services ?? []).flatMap((n) => { const m = monitorOf(kumaOf(hass), n); return [m?.status, m?.uptime30]; })].filter(Boolean) as string[];

export const findReceiver = (hass?: HomeAssistant) => Object.values(hass?.states ?? {}).find((s) => Array.isArray(s.attributes.planes) && "receiver_now" in s.attributes)?.entity_id;

const clockOf = (t: Date) => t.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);

export function flightsView(hass: HomeAssistant, cfg: NspFlightsConfig, now: number): FlightsView {
  const s: HassEntity | undefined = hass.states[cfg.entity], a = s?.attributes ?? {}, unit = cfg.distance ?? "mi", per = PER_NM[unit];
  const dist = (nm?: number) => (nm === undefined ? undefined : [fmtNum(nm * per, nm * per < 10 ? 1 : 0), unit]);
  // Some of the receiver's figures are in metres, and the day's own in nautical miles.
  const metres = (v: unknown) => { const m = num(v); return m ? dist(m / 1852) : undefined; };
  const heard = s ? num(parseFloat(s.state)) : undefined;
  const age = num(a.receiver_now) ? now - a.receiver_now * 1000 : undefined;
  const running = num(a.since) !== undefined ? lasted(now - a.since * 1000) : undefined;
  type Hit = { value?: number; distance?: number; flight?: string; type?: string } | null | undefined;
  const who = (h: Hit) => [h?.flight, h?.type].filter(Boolean).join(" ");
  const count = (v: unknown) => (num(v) !== undefined ? fmtNum(v as number, 0, { group: true }) : undefined);
  const plain = (v: unknown, u: string, places = 0) => (num(v) === undefined ? undefined : [fmtNum(v as number, places, { group: true }), u]);
  const stat = (k: Extra): [string[] | undefined, string?] => {
    const h = a[k === "furthest" ? "furthest_today" : k] as Hit;
    switch (k) {
      case "closest": return [dist(num(h?.value)), who(h)];
      case "highest": return [plain(h?.value, "ft"), who(h)];
      case "fastest": return [plain(h?.value, "kn"), who(h)];
      case "record": case "furthest": return [dist(num(h?.distance)), who(h)];
      case "military": case "helicopters": return [plain(a[k], "")];
      case "common": return [a.common_type ? [a.common_type, ""] : undefined];
      case "busiest": { const t = new Date(a.busiest_hour ?? NaN); return [isNaN(+t) ? undefined : [clockOf(t), ""]]; }
      case "new_types": return [Array.isArray(a.new_types) ? [String(a.new_types.length), ""] : undefined, (a.new_types ?? []).slice(0, 3).join(", ")];
      case "best": return [metres(a.range_best)];
      case "range": return [metres(a.range)];
      case "located": return [plain(a.with_position, "")];
      case "messages": return [plain(a.messages_per_second, "/s")];
      case "positions": return [plain(a.positions_per_second, "/s")];
      case "signal": case "noise": case "peak": case "gain": return [plain(a[k], "dB", 1)];
      case "snr": return [num(a.signal) !== undefined && num(a.noise) !== undefined ? plain(a.signal - a.noise, "dB", 1) : undefined];
      case "strong": return [plain(a.strong, "%", 1)];
      case "dropped": return [plain(a.dropped, "%", num(a.dropped) ? 2 : 0)];
      case "cpu": return [plain(a.cpu, "%")];
      case "ppm": return [plain(a.ppm, "ppm", 1)];
      case "since": return [running ? [running, ""] : undefined];
      default: return [undefined];
    }
  };
  const lines: Line[] = [];
  // The FR24 feeder as the HomeLab integration reads it, then anything Uptime Kuma checks.
  const fr = a.fr24 as { status?: string; connected?: boolean; aircraft?: number | null; since?: number | null } | null | undefined;
  if (fr) lines.push({ name: "FR24 feeder", health: fr.connected ? "up" : "down",
    text: fr.connected ? [num(fr.aircraft) !== undefined ? `${fr.aircraft} tracked` : "", num(fr.since) !== undefined ? `up ${lasted(now - fr.since! * 1000)}` : ""].filter(Boolean).join(" · ") || "Connected" : fr.status === "disconnected" ? "Not connected" : "Not answering" });
  for (const name of cfg.services ?? []) {
    const m = monitorOf(kumaOf(hass), name), st = m ? hass.states[m.status] : undefined, up = m?.uptime30 ? parseFloat(hass.states[m.uptime30]?.state) : NaN, health = st ? healthOf(st) : "none";
    lines.push({ name, health, entity: st?.entity_id, text: health === "down" ? "Down" : Number.isFinite(up) ? `${percent(up)} in 30 days` : health === "up" ? "Up" : health === "none" ? "Not found" : "" });
  }
  return {
    heard, running, seen: count(a.seen_today), lines,
    hours: Array.isArray(a.hours) ? a.hours.map(num) : [],
    stats: (cfg.show ?? DEFAULT_STATS).map((k) => ({ label: EXTRAS[k], got: stat(k) })).filter((x) => x.label && x.got[0]).map(({ label, got }) => ({ label, value: got[0]![0], unit: got[0]![1], who: got[1] ?? "" })),
    alerts: ((a.planes ?? []) as RawPlane[]).filter(alertOf).map((p) => `${p.flight || p.reg || (p.hex ?? "").toUpperCase() || "An aircraft"}: ${alertOf(p).toLowerCase()}`),
    stale: age !== undefined && age > 120_000 ? lasted(age) : undefined,
  };
}
