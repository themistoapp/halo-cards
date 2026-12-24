import type { ActionConfig } from "../../shared/actions";
import { fmtNum } from "../../shared/format";
import type { HassEntity, HomeAssistant } from "../../shared/types";
import { favouritesOf, type Favourite, type MediaModel } from "../media/logic";
import type { SceneRow } from "../scenes/logic";
import type { ThermoModel } from "../thermostat/logic";
import { capsOf, css as rgbCss, readLight, status } from "../single-light/logic";
import { fittingOf, type NspFitting } from "./light-icons";

export interface NspMediaConfig { type: string; entity: string; name?: string }
/** A button under the thermostat: a switch, lock or sensor of its own, or one of the thermostat's modes or presets. */
export interface NspThermoButton {
  /** Any entity. Left out with mode or preset: the thermostat itself. */
  entity?: string;
  /** Toggles the thermostat between this HVAC mode (e.g. heat) and off. */
  mode?: string;
  /** Toggles the thermostat's preset (e.g. eco) on and off. */
  preset?: string;
  name?: string;
  /** A built-in icon (filter, bubbles, lock, eco, heat, power) or any mdi: icon. */
  icon?: string;
  /** The colour when on: blue, orange, green, red, white or any CSS colour. */
  colour?: string;
  tap_action?: ActionConfig;
  hold_action?: ActionConfig;
}
export interface NspThermostatConfig { type: string; entity: string; name?: string; buttons?: NspThermoButton[] }
export interface NspLightPresetsConfig { type: string; scenes: (string | SceneRow)[] }
export interface NspMediaPresetsConfig {
  type: string;
  entity: string;
  /** Sonos favourites by name or id, or your own items, in order. Left out: the first twelve favourites. */
  presets?: (string | { name: string; media_content_id: string; media_content_type?: string; image?: string })[];
  favourites_entity?: string;
}

/** How many favourites to offer when none are chosen. */
export const DEFAULT_PRESETS = 12;

// --- Media ---

/** "Chuck Berry" and "Playing on Lounge": the two halves of the line under the title. */
export function mediaLine(m: MediaModel, player: string): { title: string; who?: string; where: string } {
  if (!m.title) return { title: "Nothing playing", where: player };
  const a = m.source.attributes;
  const who = a.media_artist || (a.media_channel !== m.title ? a.media_channel : undefined) || (m.live ? "Live" : undefined);
  return { title: m.title, who: who ? String(who) : undefined, where: `${m.phase === "playing" ? "Playing" : "Paused"} on ${player}` };
}

// --- Media presets ---

export function presetsOf(hass: HomeAssistant, cfg: NspMediaPresetsConfig): Favourite[] {
  const all = favouritesOf(hass, { type: cfg.type, entity: cfg.entity, favourites_entity: cfg.favourites_entity });
  if (!cfg.presets?.length) return all.slice(0, DEFAULT_PRESETS);
  return cfg.presets.flatMap((p): Favourite[] => {
    if (typeof p !== "string") return p?.media_content_id ? [{ ...p, media_content_type: p.media_content_type || "favorite_item_id" }] : [];
    const f = all.find((x) => x.media_content_id === p) ?? all.find((x) => x.name === p);
    return f ? [f] : [];
  });
}

// --- Thermostat ---

const modeName = (mode: string) => (mode.charAt(0).toUpperCase() + mode.slice(1)).replace(/_/g, " ");

/** `status` is only the mode (Heat or Off). Whether it is heating right now shows in the colour of the target, `tone`. */
export interface NspThermo { status: string; now: string; target: string; tone: "heat" | "on" | "off"; on: boolean; canStep: boolean }

export function thermoView(m: ThermoModel): NspThermo {
  // Half degrees always show, even on a thermostat that moves in whole ones.
  const num = (v: number) => fmtNum(v, v % 1 || m.step % 1 ? 1 : 0);
  const on = m.available && m.mode !== "off";
  return {
    on,
    status: !m.available ? "Unavailable" : !on ? "Off" : modeName(m.mode),
    now: m.cur === undefined ? "" : `${fmtNum(m.cur, 1)}°`,
    target: m.tgt === undefined ? "–" : `${num(m.tgt)}°`,
    tone: !on ? "off" : m.tone === "heat" ? "heat" : "on",
    canStep: on && m.tgt !== undefined,
  };
}

export const THERMO_ICONS = ["filter", "bubbles", "lock", "eco", "heat", "power"] as const;
const COLOURS: Record<string, string> = { blue: "#5ac8fa", orange: "#ff8a3d", green: "#5fd18b", red: "#ff5a52", white: "#f2f2f2" };
export interface NspThermoButtonView {
  label: string;
  /** A built-in icon name, or an mdi: icon; empty: the entity's own icon. */
  icon: string;
  on: boolean;
  colour: string;
  available: boolean;
  /** The entity more-info and a toggle act on. */
  entity: string;
  /** What a plain tap does; undefined: read only (a sensor), so tap opens more-info. */
  service?: { domain: string; service: string; data: Record<string, unknown> };
}

const guessIcon = (id: string) => /filter|pump|circ/.test(id) ? "filter" : /bubble|blower|air|jet/.test(id) ? "bubbles" : /eco/.test(id) ? "eco" : /heat/.test(id) ? "heat" : "";

/** What one button shows and does. Toggling a mode goes back to off; toggling a preset goes back to "none" (or the first other preset). */
export function thermoButton(hass: HomeAssistant, climate: string, b: NspThermoButton): NspThermoButtonView {
  const id = b.entity || climate, s = hass.states[id], a = s?.attributes ?? {};
  const available = !!s && s.state !== "unavailable" && s.state !== "unknown";
  const named = b.name || (a.friendly_name as string | undefined) || id.split(".")[1]?.replace(/_/g, " ") || id;
  const col = (fallback: string) => (b.colour ? COLOURS[b.colour] ?? b.colour : fallback);
  if (b.preset) {
    const on = a.preset_mode === b.preset, presets: string[] = Array.isArray(a.preset_modes) ? a.preset_modes : [];
    const off = presets.includes("none") ? "none" : presets.find((p) => p !== b.preset) ?? "none";
    return { label: b.name || modeName(b.preset), icon: b.icon || (b.preset === "eco" ? "eco" : "power"), on, colour: col(COLOURS.green), available, entity: id,
      service: { domain: "climate", service: "set_preset_mode", data: { entity_id: id, preset_mode: on ? off : b.preset } } };
  }
  if (b.mode) {
    const on = s?.state === b.mode;
    return { label: b.name || modeName(b.mode), icon: b.icon || (b.mode === "heat" ? "heat" : "power"), on, colour: col(b.mode === "heat" ? COLOURS.orange : COLOURS.blue), available, entity: id,
      service: { domain: "climate", service: "set_hvac_mode", data: { entity_id: id, hvac_mode: on ? "off" : b.mode } } };
  }
  const domain = id.split(".")[0];
  if (domain === "lock") {
    // Unlocked is the state to notice, so it is the one drawn in colour.
    const open = s?.state === "unlocked" || s?.state === "open";
    return { label: b.name || (!available ? "Lock" : open ? "Unlocked" : s!.state === "locked" ? "Locked" : modeName(s!.state)), icon: b.icon || "lock", on: open, colour: col(COLOURS.orange), available, entity: id,
      service: { domain: "lock", service: open ? "lock" : "unlock", data: { entity_id: id } } };
  }
  const on = s?.state === "on" || s?.state === "open";
  const readOnly = domain === "binary_sensor" || domain === "sensor";
  return { label: named, icon: b.icon || guessIcon(id), on, colour: col(COLOURS.blue), available, entity: id,
    service: readOnly ? undefined : { domain: "homeassistant", service: "toggle", data: { entity_id: id } } };
}

// --- Lights ---

export interface NspLightRow {
  entity: string;
  /** Default: switch the light. Sliding sideways always dims. */
  tap_action?: ActionConfig;
  /** Default: more-info. */
  hold_action?: ActionConfig;
  name?: string;
  /** Line icon for the fitting (see light-icons.ts). Halo Light names work too: bar, none. */
  fitting?: string;
  /** Any mdi icon, in place of the fitting. */
  icon?: string;
}
/** One light (`entity`), or a room of them (`lights`, with `name` as the room's heading), or just the area header (no lights). */
export interface NspLightConfig extends NspHeaderParts {
  type: string;
  tap_action?: ActionConfig;
  hold_action?: ActionConfig;
  entity?: string;
  name?: string;
  fitting?: string;
  icon?: string;
  lights?: (string | NspLightRow)[];
  /** Glow for lights that report no colour of their own. Default warm white. */
  colour?: string;
}

export interface NspLightTile {
  entity: string; name: string; fitting: NspFitting; icon?: string;
  available: boolean; on: boolean; dimmable: boolean; pct: number;
  /** The colour it gives out, for the icon and the brightness line. */
  glow: string;
  /** Top right: "64%", "On", "Off" or "Unavailable". */
  level: string;
  /** For screen readers: "Pendants, Warm · 64%". */
  label: string;
  tap?: ActionConfig;
  hold?: ActionConfig;
}

/** Every row, including one just added in the editor that has no entity yet. */
export const allLightRowsOf = (cfg: NspLightConfig): NspLightRow[] =>
  (cfg.lights ?? []).map((r) => (typeof r === "string" ? { entity: r } : r)).filter((r) => r && typeof r === "object");

export const isRoom = (cfg: NspLightConfig) => Array.isArray(cfg.lights);

export const lightRowsOf = (cfg: NspLightConfig): NspLightRow[] =>
  isRoom(cfg) ? allLightRowsOf(cfg).filter((r) => r.entity)
    : cfg.entity ? [{ entity: cfg.entity, name: cfg.name, fitting: cfg.fitting, icon: cfg.icon, tap_action: cfg.tap_action, hold_action: cfg.hold_action }] : [];

export function lightTile(hass: HomeAssistant, row: NspLightRow, colour?: string): NspLightTile {
  const s = hass.states[row.entity];
  const l = readLight(s, { type: "", entity: row.entity, colour });
  const dimmable = capsOf(s).dimmable;
  const name = row.name || (s?.attributes.friendly_name as string | undefined) || row.entity.replace(/^light\./, "").replace(/_/g, " ");
  const level = !l.available ? "Unavailable" : !l.on ? "Off" : dimmable ? `${l.pct}%` : "On";
  return {
    entity: row.entity, name, fitting: fittingOf(row.fitting), icon: row.icon || undefined,
    available: l.available, on: l.on, dimmable, pct: l.on ? l.pct : 0,
    glow: rgbCss(l.glow), level,
    label: `${name}, ${l.available && l.on ? status(l, dimmable) : level}`,
    tap: row.tap_action?.action ? row.tap_action : undefined, hold: row.hold_action?.action ? row.hold_action : undefined,
  };
}

// --- Area header: name, last motion, the motion sensor's battery and the hold pin ---

/** Each part takes an entity and its own tap and hold. Defaults: motion and battery open more-info on tap; the pin toggles on tap and opens more-info on hold. */
export interface NspHeaderParts {
  motion?: string;
  motion_tap_action?: ActionConfig;
  motion_hold_action?: ActionConfig;
  battery?: string;
  battery_tap_action?: ActionConfig;
  battery_hold_action?: ActionConfig;
  override?: string;
  override_tap_action?: ActionConfig;
  override_hold_action?: ActionConfig;
}
export type HeaderPart = "motion" | "battery" | "override";
export const HEADER_PARTS: HeaderPart[] = ["motion", "battery", "override"];

export const hasHeader = (cfg: NspHeaderParts) => HEADER_PARTS.some((p) => !!cfg[p]);

/** The action for a part's gesture, with its default. */
export function partAction(cfg: NspHeaderParts, part: HeaderPart, g: "tap" | "hold"): ActionConfig {
  const set = cfg[`${part}_${g}_action`];
  if (set?.action) return set;
  if (part === "override") return { action: g === "tap" ? "toggle" : "more-info" };
  return { action: g === "tap" ? "more-info" : "none" };
}

/** "Now" while the sensor sees someone, else how long since it last did: "<1 min", "12 min", "3 h", "2 d". */
export function motionText(s: HassEntity | undefined, now = Date.now()): { text: string; now: boolean } {
  if (!s || s.state === "unavailable" || s.state === "unknown") return { text: "–", now: false };
  if (s.state === "on") return { text: "Now", now: true };
  const mins = Math.floor((now - Date.parse(s.last_changed)) / 60_000);
  if (!(mins >= 0)) return { text: "–", now: false };
  return { text: mins < 1 ? "<1 min" : mins < 60 ? `${mins} min` : mins < 1440 ? `${Math.floor(mins / 60)} h` : `${Math.floor(mins / 1440)} d`, now: false };
}

/** A battery percentage, or a binary low-battery sensor ("Low" or "OK"). Low is under 20%. */
export function batteryText(s: HassEntity | undefined): { text: string; pct: number; low: boolean } {
  if (!s || s.state === "unavailable" || s.state === "unknown") return { text: "–", pct: 0, low: false };
  if (s.entity_id.startsWith("binary_sensor.")) return s.state === "on" ? { text: "Low", pct: 10, low: true } : { text: "OK", pct: 100, low: false };
  const v = Number(s.state);
  if (!Number.isFinite(v)) return { text: s.state, pct: 0, low: false };
  const pct = Math.max(0, Math.min(100, Math.round(v)));
  return { text: `${pct}%`, pct, low: pct < 20 };
}

// --- Number plates ---

export interface NspPlatesConfig {
  type: string;
  /** A UniFi Protect camera's "Vehicle" event entity; `entities` adds more cameras. */
  entity?: string;
  entities?: string[];
  name?: string;
  /** How many cars to list (default 5). */
  count?: number;
  /** How far back to look in the history when the card loads, in hours (default 168, a week). */
  hours?: number;
  /** Plates you know, as `AB12 CDE: Sam's car`. Spaces and case are ignored when matching. */
  plates?: Record<string, string> | { plate: string; name?: string }[];
  /** Swap the icon for a vehicle type: `suv: mdi:jeepney`, or your own single-colour SVG as `suv: /local/icons/x5.svg`. */
  vehicle_icons?: Record<string, string>;
  tap_action?: ActionConfig;
}
export interface PlateHit { id: string; t: number; plate: string; camera: string; colour?: string; vtype?: string }
export interface PlateRow { id: string; t: number; plate: string; name?: string; known: boolean; camera: string; icon: string; tint: string; desc?: string }

/** Protect's vehicle types, as the card's own words and Home Assistant's icon for each. */
const VEHICLES: [RegExp, string, string][] = [
  [/^(sedan|saloon)$/, "sedan", "mdi:car-side"],
  [/^hatch(back)?$/, "hatchback", "mdi:car-hatchback"],
  [/^(suv|crossover|jeep)$/, "SUV", "mdi:car-estate"],
  [/^(wagon|estate|stationwagon)$/, "estate", "mdi:car-estate"],
  [/^pickup(truck)?$/, "pickup", "mdi:car-pickup"],
  [/^(minivan|mpv|peoplecarrier)$/, "people carrier", "mdi:van-passenger"],
  [/^van$/, "van", "mdi:van-utility"],
  [/^(truck|lorry|semi|semitruck)$/, "lorry", "mdi:truck"],
  [/^bus$/, "bus", "mdi:bus-side"],
  [/^(motorcycle|motorbike|scooter)$/, "motorbike", "mdi:motorbike"],
  [/^(bicycle|bike)$/, "bicycle", "mdi:bicycle"],
  [/^(sports|sportscar|coupe|convertible)$/, "sports car", "mdi:car-sports"],
];
/** Car colours, lifted a little so they read on the dark card; black is drawn dark grey or it would vanish. */
const CAR_COLOURS: Record<string, string> = {
  white: "#f2f2f2", silver: "#c7c7cc", grey: "#8e8e93", gray: "#8e8e93", black: "#5c5c60", red: "#ff5a52", maroon: "#c0443e", blue: "#4d8dff", navy: "#4a6fd1",
  green: "#5fd18b", yellow: "#f5c518", gold: "#d4af37", orange: "#ff8a3d", brown: "#a0703c", beige: "#d8c3a0", purple: "#a77bf3", pink: "#ff7eb6",
};
const word = (v: unknown) => String((v && typeof v === "object" ? (v as { val?: unknown }).val : v) ?? "").toLowerCase().replace(/[^a-z]/g, "");

/** The icon, its colour and a description such as "Red SUV" for a reading's colour and type. */
export function vehicleLook(colour: string | undefined, vtype: string | undefined, icons: Record<string, string> = {}) {
  const v = vtype ? VEHICLES.find(([re]) => re.test(vtype)) : undefined;
  const custom = Object.entries(icons).find(([k]) => word(k) === vtype || (v && word(k) === word(v[1])))?.[1];
  const tint = (colour && CAR_COLOURS[colour]) || "#8f8f91";
  const col = colour && CAR_COLOURS[colour] ? colour[0].toUpperCase() + colour.slice(1) : "";
  const kind = v?.[1] ?? (vtype ? vtype : "");
  const desc = col && kind ? `${col} ${kind}` : col ? `${col} car` : kind ? kind[0].toUpperCase() + kind.slice(1) : undefined;
  return { icon: custom ?? v?.[2] ?? "mdi:car-side", tint, desc };
}

export const normPlate = (s: unknown) => String(s ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
/** UK plates read without their space ("AB12CDE") get it back. */
export const ukPlate = (p: string) => p.replace(/^([A-Z]{2}\d{2})([A-Z]{3})$/, "$1 $2");

export const plateEntities = (c: NspPlatesConfig) => [...new Set([c.entity, ...(c.entities ?? [])].filter((e): e is string => !!e))];

export function knownPlates(c: NspPlatesConfig): Map<string, { label: string; name: string }> {
  const list = Array.isArray(c.plates) ? c.plates.map((p) => [p?.plate, p?.name] as const) : Object.entries(c.plates ?? {});
  const out = new Map<string, { label: string; name: string }>();
  for (const [p, n] of list) { const k = normPlate(p); if (k) out.set(k, { label: String(p).toUpperCase().trim(), name: String(n ?? "").trim() || ukPlate(k) }); }
  return out;
}

/** One reading of a vehicle event entity, from the live state or a history row. Readings without a plate are skipped. */
export function plateHit(camera: string, s: { state?: string; attributes?: Record<string, unknown> } | undefined, fallbackMs?: number): PlateHit | undefined {
  const a = s?.attributes ?? {};
  const plate = normPlate(a.license_plate);
  if (!plate) return undefined;
  const t = [s?.state, a.clock_best_wall].map((x) => Date.parse(String(x ?? ""))).find((x) => Number.isFinite(x)) ?? fallbackMs ?? 0;
  const more = (a.attributes ?? {}) as Record<string, unknown>;
  const colour = word(more.color ?? more.colour ?? a.color) || undefined, vtype = word(more.vehicleType ?? more.vehicle_type ?? a.vehicle_type) || undefined;
  return { id: String(a.event_id ?? `${camera}@${t}`), t, plate, camera, colour, vtype };
}

/** Newest first, one row per Protect event (a later reading of the same event replaces the earlier). */
export function plateRows(hits: Iterable<PlateHit>, c: NspPlatesConfig): PlateRow[] {
  const byId = new Map<string, PlateHit>();
  for (const h of hits) byId.set(h.id, h);
  const known = knownPlates(c);
  return [...byId.values()].sort((a, b) => b.t - a.t).slice(0, Math.max(1, c.count ?? 5)).map((h) => {
    const k = known.get(h.plate);
    return { id: h.id, t: h.t, camera: h.camera, plate: k?.label ?? ukPlate(h.plate), name: k?.name, known: !!k, ...vehicleLook(h.colour, h.vtype, c.vehicle_icons) };
  });
}

/** "Now", "12 min", "3 h", "Yesterday", "Mon", then "12 Dec". */
export function plateAgo(t: number, now = Date.now()): string {
  const mins = Math.floor((now - t) / 60_000);
  if (mins < 1) return "Now";
  if (mins < 60) return `${mins} min`;
  const d = new Date(t), today = new Date(now);
  const days = Math.round((new Date(today.toDateString()).getTime() - new Date(d.toDateString()).getTime()) / 86_400_000);
  if (days === 0) return `${Math.floor(mins / 60)} h`;
  if (days === 1) return "Yesterday";
  if (days < 7) return d.toLocaleDateString(undefined, { weekday: "short" });
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

// --- Update card (Halo Cards, or any update entity) ---

export interface HaloUpdateConfig { type: string; entity?: string; name?: string; hold_action?: ActionConfig }
export interface UpdateView {
  entity?: string;
  name: string;
  kind: "missing" | "current" | "update" | "installing" | "reload" | "restart";
  status: string;
  button?: string;
  icon: "ok" | "get" | "reload" | "power" | "none";
  colour: string;
  progress?: number;
}
/** A Home Assistant repair, as repairs/list_issues gives it. */
export interface RepairIssue { domain: string; issue_id: string; translation_key?: string; translation_placeholders?: Record<string, string> | null; dismissed_version?: string | null }
const bare = (v: unknown) => String(v ?? "").trim().replace(/^v/i, "");
const squash = (v: unknown) => String(v ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");

/** Whether an update entity is the one for Halo Cards: its id or title says so. */
export const isHaloUpdate = (hass: HomeAssistant, e: string) =>
  /halo[_ ]?cards/i.test(e) || /halo[_ -]?cards/i.test(String(hass.states[e]?.attributes.title ?? hass.states[e]?.attributes.friendly_name ?? ""));

/** The update entity for Halo Cards (from the Marketplace, or HACS before it), preferring one whose id says so. */
export function findUpdateEntity(hass: HomeAssistant): string | undefined {
  const ids = Object.keys(hass.states).filter((e) => e.startsWith("update."));
  return ids.find((e) => /halo[_ ]?cards/i.test(e)) ?? ids.find((e) => isHaloUpdate(hass, e));
}

/** The update's name: your own, else the entity's title, else its friendly name without HACS's " update". */
export function updateName(hass: HomeAssistant, entity: string | undefined, cfg: { name?: string }): string {
  if (cfg.name) return cfg.name;
  const a = entity ? hass.states[entity]?.attributes : undefined;
  return String(a?.title ?? a?.friendly_name ?? "Halo Cards").replace(/\s+update$/i, "") || "Halo Cards";
}

/**
 * Whether Home Assistant has a "restart required" repair up for this update. The Marketplace keys it by the repository's
 * id (`restart_required_<id>_<version>`), the id the update entity is registered under; HACS, before it, by name.
 */
export function needsRestart(issues: RepairIssue[], hass: HomeAssistant, entity: string | undefined, repoId?: string): boolean {
  if (!entity) return false;
  const a = hass.states[entity]?.attributes ?? {};
  const names = [a.title, a.friendly_name, entity.replace(/^update\./, "").replace(/_update$/, "")].map(squash).filter(Boolean);
  return issues.some((i) => {
    if ((i.domain !== "marketplace" && i.domain !== "hacs") || !/^restart_required/.test(i.issue_id) || i.dismissed_version) return false;
    if (repoId && i.domain === "marketplace") return i.issue_id.startsWith(`restart_required_${repoId}_`);
    const n = squash(i.translation_placeholders?.name);
    return !!n && names.some((x) => x === n || x.replace(/update$/, "") === n);
  });
}

/**
 * What the update card shows. `running` is the Halo Cards version this screen loaded: only the Halo Cards entity compares
 * against it (to offer Reload); for anything else `restart` says whether HACS wants Home Assistant restarted.
 */
export function updateView(hass: HomeAssistant, cfg: HaloUpdateConfig, running: string, restart = false): UpdateView {
  const entity = cfg.entity ?? findUpdateEntity(hass), s = entity ? hass.states[entity] : undefined, name = updateName(hass, entity, cfg);
  const halo = !!entity && isHaloUpdate(hass, entity);
  if (!s) return { entity, name, kind: "missing", status: cfg.entity ? `${cfg.entity} wasn't found` : `${running} · its update entity wasn't found`, icon: "none", colour: "#8f8f91" };
  const a = s.attributes, installed = bare(a.installed_version), latest = bare(a.latest_version);
  const busy = a.in_progress;
  if (busy === true || typeof busy === "number")
    return { entity, name, kind: "installing", status: `Installing ${latest || "the update"}…`, icon: "get", colour: "#5ac8fa", progress: typeof busy === "number" ? Math.max(0, Math.min(100, busy)) : undefined };
  if (halo && installed && installed !== bare(running))
    return { entity, name, kind: "reload", status: `${installed} installed · this screen runs ${bare(running)}`, button: "Reload", icon: "reload", colour: "#ff8a3d" };
  if (s.state === "on" && latest && latest !== installed)
    return { entity, name, kind: "update", status: `${latest} is out · you have ${installed || "?"}`, button: "Update", icon: "get", colour: "#5ac8fa" };
  if (restart && !halo)
    return { entity, name, kind: "restart", status: `${installed} installed · restart to load it`, button: "Restart", icon: "power", colour: "#ff8a3d" };
  return { entity, name, kind: "current", status: `${installed || (halo ? bare(running) : "?")} · up to date`, button: "Check", icon: "ok", colour: "#5fd18b" };
}
