import type { ActionConfig } from "../../shared/actions";
import { fmtNum } from "../../shared/format";
import type { HassEntity, HomeAssistant } from "../../shared/types";
import { favouritesOf, type Favourite, type MediaModel } from "../media/logic";
import type { SceneRow } from "../scenes/logic";
import type { ThermoModel } from "../thermostat/logic";
import { capsOf, css as rgbCss, readLight, status } from "../single-light/logic";
import { fittingOf, type NspFitting } from "./light-icons";

export interface NspMediaConfig { type: string; entity: string; name?: string }
export interface NspThermostatConfig { type: string; entity: string; name?: string }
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
