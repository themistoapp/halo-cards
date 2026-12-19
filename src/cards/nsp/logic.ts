import { fmtNum } from "../../shared/format";
import type { HomeAssistant } from "../../shared/types";
import { favouritesOf, type Favourite, type MediaModel } from "../media/logic";
import type { SceneRow } from "../scenes/logic";
import type { ThermoModel } from "../thermostat/logic";

export interface NspMediaConfig { type: string; entity: string; name?: string }
export interface NspThermostatConfig { type: string; entity: string; name?: string }
export interface NspLightPresetsConfig { type: string; scenes: (string | SceneRow)[] }
export interface NspMediaPresetsConfig {
  type: string;
  entity: string;
  /** Sonos favourites by name or id, or your own items, in order. Left out: the first six favourites. */
  presets?: (string | { name: string; media_content_id: string; media_content_type?: string; image?: string })[];
  favourites_entity?: string;
}

export const MAX_PRESETS = 6;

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
  if (!cfg.presets?.length) return all.slice(0, MAX_PRESETS);
  return cfg.presets.flatMap((p): Favourite[] => {
    if (typeof p !== "string") return p?.media_content_id ? [{ ...p, media_content_type: p.media_content_type || "favorite_item_id" }] : [];
    const f = all.find((x) => x.media_content_id === p) ?? all.find((x) => x.name === p);
    return f ? [f] : [];
  }).slice(0, MAX_PRESETS);
}

// --- Thermostat ---

export interface NspThermo { status: string; now: string; target: string; tone: "heat" | "on" | "off"; on: boolean; canStep: boolean }

/** `room` is the thermostat's own reading: the model rounds it to half a degree. */
export function thermoView(m: ThermoModel, room?: unknown): NspThermo {
  const dp = m.step % 1 ? 1 : 0, deg = (v?: number) => (v === undefined ? "–" : `${fmtNum(v, dp)}°`);
  const on = m.available && m.mode !== "off";
  return {
    on,
    status: !m.available ? "Unavailable" : !on ? "Off" : m.tone === "heat" ? "Heating" : m.tone === "cool" ? "Cooling" : "Holding",
    now: typeof room === "number" ? `${fmtNum(room, 1)}°` : "",
    target: m.range ? `${fmtNum(m.low!, 0)}–${fmtNum(m.high!, 0)}°` : deg(m.tgt),
    tone: !on ? "off" : m.tone === "heat" ? "heat" : "on",
    canStep: on && (m.range || m.tgt !== undefined),
  };
}
