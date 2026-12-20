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
