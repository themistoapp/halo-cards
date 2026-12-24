import type { ActionConfig } from "../../shared/actions";
import { fmtNum } from "../../shared/format";
import type { HassEntity, HomeAssistant } from "../../shared/types";
import { healthOf, kumaIndex, lasted, monitorOf, type Health, type KumaIndex } from "../services/logic";

// Reads the HomeLab integration's Aircraft sensor (github.com/themistoapp/ha-halo-homelab).

export const EXTRAS = { closest: "Closest", highest: "Highest", fastest: "Fastest", military: "Military", helicopters: "Helicopters", common: "Most common type", busiest: "Busiest hour", new_types: "New types today", record: "Furthest ever", best: "Best range since restart", messages: "Messages", signal: "Signal and noise", strong: "Too-strong signals", since: "Running for" } as const;
export type Extra = keyof typeof EXTRAS;
export type DistanceUnit = "mi" | "km" | "nm";
export interface NspFlightsConfig {
  type: string;
  entity: string;
  name?: string;
  /** Aircraft to list, nearest first (default 4, up to 8). */
  count?: number;
  distance?: DistanceUnit;
  radar?: boolean;
  /** Aircraft in each of the last 24 hours (default on). */
  graph?: boolean;
  /** More figures, in this order. */
  show?: Extra[];
  /** Uptime Kuma monitors to tick along the bottom, such as the receiver and its feeders. */
  services?: string[];
  tap_action?: ActionConfig;
}
interface RawPlane { hex?: string; flight?: string; reg?: string; type?: string; alt?: number | "ground" | null; climb?: number; distance?: number; bearing?: number; track?: number | null; emergency?: string; squawk?: string }
export interface Plane { id: string; name: string; type: string; alt: string; dir: "up" | "down" | ""; where: string; alert: string }
export interface Blip { x: number; y: number; turn?: number }
export interface FlightsView {
  heard?: number; located: number; rate?: string; range?: string; seen?: string; far?: { text: string; who: string }; stale?: string;
  hours: (number | undefined)[]; extras: { label: string; value: string; who: string }[];
  planes: Plane[]; blips: Blip[]; ring: string; services: { name: string; health: Health; entity?: string }[];
}

const PER_NM: Record<DistanceUnit, number> = { mi: 1.150779, km: 1.852, nm: 1 };
const POINTS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
export const compass = (deg: number) => POINTS[Math.round((((deg % 360) + 360) % 360) / 45) % 8];
/** The next round number up, for the radar's edge. */
export const ringFor = (d: number) => [5, 10, 25, 50, 75, 100, 150, 200, 250, 300, 400].find((r) => d <= r) ?? Math.ceil(d / 100) * 100;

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
  [cfg.entity, ...(cfg.services ?? []).map((n) => monitorOf(kumaOf(hass), n)?.status)].filter(Boolean) as string[];

export const findReceiver = (hass?: HomeAssistant) => Object.values(hass?.states ?? {}).find((s) => Array.isArray(s.attributes.planes) && "receiver_now" in s.attributes)?.entity_id;

const clockOf = (t: Date) => t.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);

export function flightsView(hass: HomeAssistant, cfg: NspFlightsConfig, now: number): FlightsView {
  const s: HassEntity | undefined = hass.states[cfg.entity], a = s?.attributes ?? {}, unit = cfg.distance ?? "mi", per = PER_NM[unit];
  const dist = (nm: number) => `${fmtNum(nm * per, nm * per < 10 ? 1 : 0)} ${unit}`;
  const metres = (v: unknown) => { const m = num(v); return m ? dist(m / 1852) : undefined; };
  const heard = s ? num(parseFloat(s.state)) : undefined;
  const age = num(a.receiver_now) ? now - a.receiver_now * 1000 : undefined;
  const radar = ((a.radar ?? []) as number[][]).filter((r) => Array.isArray(r) && r.length >= 2);
  const edge = ringFor(Math.max(0, ...radar.map((r) => r[0] * per)));
  const rate = num(a.messages_per_second);
  // Older versions of the sensor give metres; the day's own figures are in nautical miles.
  type Hit = { value?: number; distance?: number; flight?: string; type?: string } | null | undefined;
  const who = (h: Hit) => [h?.flight, h?.type].filter(Boolean).join(" ");
  const count = (v: unknown) => (num(v) !== undefined ? fmtNum(v as number, 0, { group: true }) : undefined);
  const extra = (k: Extra): [string | undefined, string?] => {
    const h = a[k === "common" ? "common_type" : k] as Hit, val = num(h?.value);
    switch (k) {
      case "closest": return [val !== undefined ? dist(val) : undefined, who(h)];
      case "highest": return [val !== undefined ? `${count(val)} ft` : undefined, who(h)];
      case "fastest": return [val !== undefined ? `${count(val)} kn` : undefined, who(h)];
      case "record": return [num(h?.distance) !== undefined ? dist(h!.distance!) : undefined, who(h)];
      case "military": case "helicopters": return [count(a[k])];
      case "common": return [a.common_type || undefined];
      case "busiest": { const t = new Date(a.busiest_hour ?? NaN); return [isNaN(+t) ? undefined : clockOf(t)]; }
      case "new_types": return [Array.isArray(a.new_types) ? a.new_types.slice(0, 4).join(", ") + (a.new_types.length > 4 ? ` +${a.new_types.length - 4}` : "") || "None" : undefined];
      case "best": return [metres(a.range_best)];
      case "messages": return [rate !== undefined ? `${count(rate)}/s` : undefined];
      case "signal": return [num(a.signal) !== undefined ? `${fmtNum(a.signal, 0)} / ${num(a.noise) !== undefined ? fmtNum(a.noise, 0) : "–"} dB` : undefined];
      case "strong": return [num(a.strong) !== undefined ? `${fmtNum(a.strong, 1)}%` : undefined];
      case "since": return [num(a.since) !== undefined ? lasted(now - a.since * 1000) : undefined];
      default: return [undefined];
    }
  };
  const far = a.furthest_today as Hit;
  const planes = [...((a.planes ?? []) as RawPlane[])].map((p) => ({ p, alert: alertOf(p) })).sort((x, y) => Number(!!y.alert) - Number(!!x.alert))
    .slice(0, Math.min(8, Math.max(0, cfg.count ?? 4))).map(({ p, alert }): Plane => {
      const alt = num(p.alt), climb = p.climb ?? 0;
      return {
        id: p.hex ?? "", name: p.flight || p.reg || (p.hex ?? "").toUpperCase() || "Unknown", type: p.type ?? "", alert,
        alt: p.alt === "ground" ? "On the ground" : alt !== undefined ? `${fmtNum(Math.round(alt / 100) * 100, 0, { group: true })} ft` : "",
        // Under 300 ft a minute is level flight.
        dir: alt === undefined || Math.abs(climb) < 300 ? "" : climb > 0 ? "up" : "down",
        where: num(p.distance) !== undefined ? `${dist(p.distance!)} ${compass(p.bearing ?? 0)}` : "",
      };
    });
  return {
    heard, located: num(a.with_position) ?? 0, planes, ring: `${edge} ${unit}`,
    range: metres(a.range), seen: count(a.seen_today), far: num(far?.distance) !== undefined ? { text: dist(far!.distance!), who: far!.flight ?? "" } : undefined,
    hours: Array.isArray(a.hours) ? a.hours.map(num) : [],
    extras: (cfg.show ?? []).map((k) => ({ label: EXTRAS[k], got: extra(k) })).filter((x) => x.label && x.got[0]).map(({ label, got }) => ({ label, value: got[0]!, who: got[1] ?? "" })),
    stale: age !== undefined && age > 120_000 ? lasted(age) : undefined,
    blips: radar.map(([d, b, track]) => { const r = (d * per) / edge, t = (b * Math.PI) / 180; return { x: r * Math.sin(t), y: -r * Math.cos(t), turn: track >= 0 ? track : undefined }; }),
    services: (cfg.services ?? []).map((name) => { const m = monitorOf(kumaOf(hass), name), st = m ? hass.states[m.status] : undefined; return { name, health: st ? healthOf(st) : "none", entity: st?.entity_id }; }),
  };
}
