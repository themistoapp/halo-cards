import type { ActionConfig } from "../../shared/actions";
import { chartColour } from "../../shared/tile";
import type { HassEntity, HomeAssistant } from "../../shared/types";
import { nameOf } from "./base";
import { knownPlates, normPlate, plateAgo, ukPlate, type NspPlatesConfig } from "./logic";

/** Something that counts as a trigger: a detection sensor, an event entity, or any entity reaching a given state. */
export interface NspTrigger {
  entity: string;
  name?: string;
  icon?: string;
  colour?: string;
  /** The state that counts (default "on"), or for an event entity the event types that do (default all). */
  state?: string | string[];
}
export interface NspCamera {
  entity: string;
  name?: string;
  /** Left out: the camera's own person, vehicle, animal, package and doorbell sensors. An empty list shows none. */
  triggers?: (string | NspTrigger)[];
}
export interface NspCameraConfig extends Partial<NspCamera> {
  type: string;
  cameras?: (string | NspCamera)[];
  /** large (default): three slots, the whole 16:9 picture. tile: two slots, cropped top and bottom. */
  layout?: "large" | "tile";
  fit?: "cover" | "contain";
  /** How many triggers to show (default 4). */
  count?: number;
  /** How far back to look in the history, in hours (default 72). */
  hours?: number;
  /** Seconds between pictures (default 10); every 3 seconds while something is detected. */
  refresh?: number;
  /** Seconds of live video after a tap (default 60); 0 plays until tapped again. */
  live_seconds?: number;
  /** Switch to the camera that has just triggered (default on), for `focus_seconds` (default 60). */
  auto_focus?: boolean;
  focus_seconds?: number;
  plates?: NspPlatesConfig["plates"];
  tap_action?: ActionConfig;
  hold_action?: ActionConfig;
}

type Kind = { key: string; re: RegExp; name: string; icon: string; colour: string };
// Tested in this order against the translation key or id, so "front_doorbell_person_detected" is a person.
const KINDS: Kind[] = [
  { key: "person", re: /(^|_)(person|people|human|pedestrian|face)(_|$)/, name: "Person", icon: "mdi:walk", colour: "#ff8a3d" },
  { key: "vehicle", re: /(^|_)(vehicle(_detected)?|car(_detected)?|license_plate)$/, name: "Vehicle", icon: "mdi:car-side", colour: "#5ac8fa" },
  { key: "animal", re: /(^|_)(animal|pet|dog|cat|dog_cat)(_detected)?$/, name: "Animal", icon: "mdi:paw", colour: "#5fd18b" },
  { key: "package", re: /(^|_)(package|parcel)(_|$)/, name: "Package", icon: "mdi:package-variant-closed", colour: "#f5c518" },
  { key: "motion", re: /(^|_)motion(_|$)/, name: "Motion", icon: "mdi:motion-sensor", colour: "#b9b9bb" },
  { key: "doorbell", re: /(^|_)(doorbell|visitor|ring|ding)$/, name: "Doorbell", icon: "mdi:bell-ring", colour: "#ff7eb6" },
];
export const kindOf = (s: string) => KINDS.find((k) => k.re.test(s.toLowerCase()));

export function camerasOf(c: NspCameraConfig): NspCamera[] {
  const list = (c.cameras ?? []).map((x) => (typeof x === "string" ? { entity: x } : x)).filter((x) => x?.entity);
  return list.length ? list : c.entity ? [{ entity: c.entity, name: c.name, triggers: c.triggers }] : [];
}

/** The detection sensors on the camera's own device: one per kind, a sensor before an event. Motion only when there is nothing better. */
export function autoTriggers(hass: HomeAssistant, camera: string, plates = false): NspTrigger[] {
  const reg = hass.entities ?? {}, device = reg[camera]?.device_id;
  if (!device) return [];
  const found = new Map<string, string>();
  let any: string | undefined;
  for (const id of Object.keys(reg)) {
    const [domain, object] = id.split(".");
    if (reg[id].device_id !== device || (domain !== "binary_sensor" && domain !== "event") || !hass.states[id]) continue;
    const key = reg[id].translation_key ?? object;
    if (key === "smart_detection") { any = id; continue; }
    // "Detections: motion" and "Tracking: person" say whether a setting is on, not what the camera sees.
    if (domain === "binary_sensor" && /^(detections_|tracking_)|_tracking_|_detections_/.test(key)) continue;
    const kind = kindOf(key)?.key ?? (hass.states[id].attributes.device_class === "motion" ? "motion" : undefined);
    if (!kind) continue;
    // Only the event carries the number plate.
    const prefer = kind === "vehicle" && plates ? "event" : "binary_sensor";
    if (!found.has(kind) || domain === prefer) found.set(kind, id);
  }
  const best = KINDS.filter((k) => k.key !== "motion" && found.has(k.key)).map((k) => ({ entity: found.get(k.key)! }));
  if (any && !best.some((t) => t.entity.startsWith("binary_sensor."))) return [{ entity: any }, ...best.filter((t) => kindOf(t.entity)?.key === "doorbell")];
  return best.length ? best : found.has("motion") ? [{ entity: found.get("motion")! }] : [];
}

export const triggersOf = (hass: HomeAssistant, cam: NspCamera, plates = false): NspTrigger[] =>
  cam.triggers ? cam.triggers.map((t) => (typeof t === "string" ? { entity: t } : t)).filter((t) => t?.entity) : autoTriggers(hass, cam.entity, plates);

export interface Fired { t: number; type?: string; plate?: string; active: boolean }
type StateLike = { state?: string; attributes?: Record<string, unknown> } | undefined;

/** Whether a state is this trigger going off, and when. `at` is when the state began, for entities that aren't events. */
export function firedBy(t: NspTrigger, s: StateLike, at: number): Fired | undefined {
  const want = t.state === undefined ? undefined : [t.state].flat().map(String);
  if (t.entity.startsWith("event.")) {
    const time = Date.parse(s?.state ?? ""), type = s?.attributes?.event_type as string | undefined;
    if (!Number.isFinite(time) || (want && !want.includes(String(type)))) return undefined;
    return { t: time, type, plate: normPlate(s?.attributes?.license_plate) || undefined, active: false };
  }
  return s?.state !== undefined && (want ?? ["on"]).includes(s.state) ? { t: at, active: true } : undefined;
}
export const firedNow = (t: NspTrigger, s: HassEntity | undefined) => firedBy(t, s, Date.parse(s?.last_changed ?? "") || 0);

export type HistRow = { s?: string; a?: Record<string, unknown>; lu?: number; lc?: number };
/** Every time the trigger went off in its history, oldest first. Repeats of the same state (only its attributes changed) count once. */
export function firedInHistory(t: NspTrigger, rows: HistRow[]): Fired[] {
  const out: Fired[] = [];
  let was: string | undefined;
  for (const r of rows) {
    const f = r.s === was ? undefined : firedBy(t, { state: r.s, attributes: r.a }, (r.lc ?? r.lu ?? 0) * 1000);
    was = r.s;
    if (f) out.push({ ...f, active: false });
  }
  return out;
}

export interface Chip { key: string; entity: string; name: string; icon: string; colour: string; t?: number; active: boolean; ago: string }

/** One chip per trigger, or per kind for an event entity that reports several, latest first. Those that never went off come last. */
export function chipsOf(hass: HomeAssistant, cfg: NspCameraConfig, triggers: NspTrigger[], fired: Map<string, Fired[]>, now = Date.now()): Chip[] {
  const known = knownPlates({ type: "", plates: cfg.plates }), chips: Chip[] = [];
  triggers.forEach((t) => {
    const key = triggerKey(t), latest = new Map<string, Fired | undefined>();
    const own = kindOf(hass.entities?.[t.entity]?.translation_key ?? "") ?? kindOf(t.entity.split(".")[1] ?? "");
    for (const f of fired.get(key) ?? []) {
      const kind = own ? "" : (f.type && (kindOf(f.type)?.key ?? f.type)) || "";
      if (!latest.has(kind) || latest.get(kind)!.t <= f.t) latest.set(kind, f);
    }
    if (!latest.size) latest.set("", undefined);
    for (const [kind, f] of latest) {
      const k = own ?? kindOf(kind), s = hass.states[t.entity];
      const plate = f?.plate ? known.get(f.plate)?.name ?? ukPlate(f.plate) : undefined;
      chips.push({
        key: `${key}|${kind}`, entity: t.entity, t: f?.t, active: !!f?.active,
        name: plate ?? t.name ?? k?.name ?? (kind ? kind[0].toUpperCase() + kind.slice(1).replace(/_/g, " ") : nameOf(s, t.entity)),
        icon: t.icon ?? k?.icon ?? (s?.attributes.icon as string | undefined) ?? "mdi:bell-outline",
        colour: chartColour(t.colour, true) ?? k?.colour ?? "#5ac8fa",
        ago: f?.active ? "Now" : f ? plateAgo(f.t, now) : "–",
      });
    }
  });
  return chips.sort((a, b) => Number(b.active) - Number(a.active) || (b.t ?? 0) - (a.t ?? 0)).slice(0, Math.max(1, cfg.count ?? 4));
}
export const triggerKey = (t: NspTrigger) => `${t.entity}#${[t.state ?? ""].flat().join(",")}`;

/** The camera's still, sized for the card once its shape is known, so a wall panel doesn't decode a 4K picture every few seconds. */
export function stillUrl(s: HassEntity | undefined, now: number, size?: { w: number; h: number }): string | undefined {
  const base = s?.attributes.entity_picture as string | undefined;
  if (!base) return undefined;
  return `${base}${base.includes("?") ? "&" : "?"}${size ? `width=${size.w}&height=${size.h}&` : ""}_ts=${now}`;
}
