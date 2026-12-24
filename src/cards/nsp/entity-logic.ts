import type { ActionSet } from "../../shared/actions";
import type { GraphScale } from "../../shared/history";
import { chartColour } from "../../shared/tile";
import type { HomeAssistant } from "../../shared/types";
import { defaultScale, gaugeRange, iconFor, matchRule, pretty, readValue, type ColourRule, type HaloEntityConfig } from "../entity/logic";

export type NspEntityLayout = "row" | "tile" | "half";
export type NspBarStyle = "line" | "segments" | "dot";
export interface NspSecondary { entity: string; attribute?: string; name?: string; unit?: string; decimals?: number }

export interface NspEntityConfig extends ActionSet {
  type: string;
  entity: string;
  attribute?: string;
  name?: string;
  icon?: string;
  unit?: string;
  decimals?: number;
  /** row: one slot, full width. tile: two slots, room for a graph. half: one slot, half width. */
  layout?: NspEntityLayout;
  /** A palette name (orange, teal, blue…) or any CSS colour, for the icon, bar and graph. */
  colour?: string;
  colour_rules?: ColourRule[];
  /** A progress bar, off unless set: true (a line) or its style. */
  bar?: boolean | NspBarStyle;
  min?: number;
  max?: number;
  /** A tick on the bar, such as a target. */
  target?: number;
  /** The history graph, off unless set (tile and half layouts). */
  graph?: boolean;
  graph_hours?: number;
  /** Other readings shown small: up to three on a row or tile, one on a half tile. */
  secondary?: (string | NspSecondary)[];
}

export interface NspEntityView {
  layout: NspEntityLayout;
  name: string;
  value: string;
  unit: string;
  available: boolean;
  num?: number;
  icon: string;
  stateIcon: boolean;
  colour: string;
  bar?: { style: NspBarStyle; frac: number; target?: number };
  graph?: { hours: number; scale: GraphScale };
  secondary: { name: string; value: string; unit: string }[];
}

const DEFAULT_COLOUR = "#5ac8fa";
const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

export const layoutOf = (cfg: NspEntityConfig): NspEntityLayout => (cfg.layout === "tile" || cfg.layout === "half" ? cfg.layout : "row");
export const barStyleOf = (b: NspEntityConfig["bar"]): NspBarStyle | undefined =>
  b === true ? "line" : b === "line" || b === "segments" || b === "dot" ? b : undefined;
export const secondaryList = (cfg: NspEntityConfig): NspSecondary[] =>
  (cfg.secondary ?? []).map((x) => (typeof x === "string" ? { entity: x } : x)).filter((x) => x?.entity).slice(0, layoutOf(cfg) === "half" ? 1 : 3);
export const nspEntityWatched = (cfg: NspEntityConfig) => [cfg.entity, ...secondaryList(cfg).map((x) => x.entity)];

export function nspEntityView(hass: HomeAssistant, cfg: NspEntityConfig): NspEntityView {
  const s = hass.states[cfg.entity], layout = layoutOf(cfg);
  const { value, unit, available, num } = readValue(hass, s, cfg);
  const name = cfg.name || (cfg.attribute
    ? (s && hass.formatEntityAttributeName?.(s, cfg.attribute)) || pretty(cfg.attribute)
    : (s?.attributes.friendly_name as string | undefined) || pretty(cfg.entity.split(".")[1] ?? cfg.entity));
  const rule = num === undefined ? undefined : matchRule(cfg.colour_rules, num);
  const colour = chartColour(rule ?? cfg.colour, true) ?? DEFAULT_COLOUR;
  const style = barStyleOf(cfg.bar);
  let bar: NspEntityView["bar"];
  if (style && num !== undefined) {
    const [lo, hi] = gaugeRange({ type: "", entity: cfg.entity, gauge_min: cfg.min, gauge_max: cfg.max } as HaloEntityConfig, s, unit);
    const at = (n: number) => clamp01((n - lo) / (hi - lo || 1));
    bar = { style, frac: at(num), target: cfg.target === undefined ? undefined : at(cfg.target) };
  }
  const hours = Math.max(1, Math.min(168, Math.round(cfg.graph_hours ?? 24)));
  const graph = cfg.graph && layout !== "row" && !cfg.attribute && s && num !== undefined
    ? { hours, scale: cfg.min !== undefined || cfg.max !== undefined ? "range" as GraphScale : defaultScale(s, unit) } : undefined;
  const secondary = secondaryList(cfg).map((x) => {
    const xs = hass.states[x.entity], r = readValue(hass, xs, x);
    const nm = x.name || (x.attribute ? pretty(x.attribute) : (xs?.attributes.friendly_name as string | undefined) || pretty(x.entity.split(".")[1] ?? x.entity));
    return { name: nm, value: r.value, unit: r.unit };
  });
  return { layout, name, value, unit, available, num, ...iconFor(s, cfg as unknown as HaloEntityConfig), colour, bar, graph, secondary };
}
