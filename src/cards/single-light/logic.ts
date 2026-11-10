import type { HassEntity, HomeAssistant } from "../../shared/types";
import { clamp, isAvailable } from "../../shared/util";
import { WARM_WHITE, brightnessPct } from "../light/logic";

export type Fitting = "none" | "downlight" | "pendant" | "lantern" | "path" | "bar" | "bloom" | "gem" | "chandelier" | "fairy" | "string";
/** "full" was a 12 x 4 layout; old configs that still say it get the bar. */
export type Layout = "auto" | "compact" | "mini";
/** A swatch: a white (kelvin) or a colour (hex). */
export interface Swatch { name: string; kelvin?: number; colour?: string }
export interface HaloSingleLightConfig {
  type: string;
  entity: string;
  name?: string;
  /** Picture of the fitting, in place of the icon. "none" uses the icon. */
  fitting?: Fitting;
  /** Any mdi icon, used when there's no fitting picture. Default: a bulb. */
  icon?: string;
  /** Glow for lights that report no colour of their own. Default warm white. */
  colour?: string;
  /** Default auto: mini under 240px wide, else the bar. */
  layout?: Layout | "full";
  shadow?: boolean;
}

export const FITTINGS: Fitting[] = ["none", "downlight", "pendant", "lantern", "path", "bar", "bloom", "gem", "chandelier", "fairy", "string"];
/** The whites behind the warmth button. */
export const WHITES: Swatch[] = [{ name: "Warmest", kelvin: 2200 }, { name: "Warm", kelvin: 2700 }, { name: "Neutral", kelvin: 4000 }];
/** The colours behind the colour button. */
export const COLOURS: Swatch[] = [
  { name: "Red", colour: "#f5474b" }, { name: "Orange", colour: "#f57a2e" }, { name: "Yellow", colour: "#f5d547" }, { name: "Green", colour: "#4fd06e" },
  { name: "Blue", colour: "#4790f5" }, { name: "Purple", colour: "#9847f5" }, { name: "Pink", colour: "#f547b8" },
];
const COLOUR_MODES = ["hs", "xy", "rgb", "rgbw", "rgbww"];

export type RGB = [number, number, number];

/** Kelvin to RGB (Tanner Helland's fit), the numbers behind light/logic's kelvinToCss. */
export function kelvinRgb(k: number): RGB {
  const t = k / 100;
  const r = t <= 66 ? 255 : 329.7 * Math.pow(t - 60, -0.1332);
  const g = t <= 66 ? 99.47 * Math.log(t) - 161.12 : 288.12 * Math.pow(t - 60, -0.0755);
  const b = t >= 66 ? 255 : t <= 19 ? 0 : 138.52 * Math.log(t - 10) - 305.04;
  const c = (v: number) => Math.round(clamp(v, 0, 255));
  return [c(r), c(g), c(b)];
}
export function hexRgb(hex: string): RGB | undefined {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return undefined;
  const h = m[1].length === 3 ? [...m[1]].map((c) => c + c).join("") : m[1];
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;
}
export function rgbHs([r, g, b]: RGB): [number, number] {
  const mx = Math.max(r, g, b) / 255, mn = Math.min(r, g, b) / 255, d = mx - mn;
  let h = 0;
  if (d) h = mx === r / 255 ? ((g - b) / 255 / d + 6) % 6 : mx === g / 255 ? (b - r) / 255 / d + 2 : (r - g) / 255 / d + 4;
  return [h * 60, mx ? d / mx : 0];
}
export function hsRgb(h: number, s: number): RGB {
  const f = (n: number) => { const k = (n + h / 60) % 6; return Math.round(255 * (1 - s * Math.max(0, Math.min(k, 4 - k, 1)))); };
  return [f(5), f(3), f(1)];
}
export const css = (c: RGB) => `rgb(${c[0]}, ${c[1]}, ${c[2]})`;

export const kelvinName = (k: number) => (k < 2450 ? "Warmest" : k < 3200 ? "Warm" : k < 4600 ? "Neutral" : k < 5600 ? "Cool" : "Daylight");
export function hueName(h: number, s: number) {
  if (s < 0.18) return "White";
  return h < 15 || h >= 345 ? "Red" : h < 40 ? "Orange" : h < 70 ? "Yellow" : h < 160 ? "Green" : h < 190 ? "Teal" : h < 250 ? "Blue" : h < 290 ? "Purple" : "Pink";
}

export interface Caps { dimmable: boolean; temp: boolean; colour: boolean; kMin: number; kMax: number }
export function capsOf(s?: HassEntity): Caps {
  const modes: string[] = s?.attributes.supported_color_modes ?? [];
  const kMin = Number(s?.attributes.min_color_temp_kelvin) || 2000, kMax = Number(s?.attributes.max_color_temp_kelvin) || 6500;
  return { dimmable: modes.some((m) => m !== "onoff"), temp: modes.includes("color_temp"), colour: modes.some((m) => COLOUR_MODES.includes(m)), kMin, kMax: Math.max(kMax, kMin + 100) };
}

const swatchRgb = (p: Swatch): RGB | undefined => (p.kelvin ? kelvinRgb(p.kelvin) : p.colour ? hexRgb(p.colour) : undefined);
export const swatchCss = (p: Swatch) => css(swatchRgb(p) ?? [255, 227, 189]);
/** Whites need colour temperature or colour; colours need colour. */
export const whitesFor = (caps: Caps): Swatch[] => (caps.temp || caps.colour ? WHITES : []);
export const coloursFor = (caps: Caps): Swatch[] => (caps.colour ? COLOURS : []);

/** What a swatch sends: a white as colour temperature when the light has it, else as a colour. */
export function swatchService(p: Swatch, caps: Caps): Record<string, unknown> {
  if (p.kelvin) return caps.temp ? { color_temp_kelvin: clamp(p.kelvin, caps.kMin, caps.kMax) } : { rgb_color: kelvinRgb(p.kelvin) };
  return { rgb_color: hexRgb(p.colour!) };
}

export interface LightState {
  available: boolean; on: boolean; pct: number;
  /** "temp", "colour", or "plain" (the light gives no colour). */
  mode: "temp" | "colour" | "plain";
  kelvin: number; hue: number; sat: number;
  glow: RGB;
}

export function readLight(s: HassEntity | undefined, cfg: HaloSingleLightConfig): LightState {
  const caps = capsOf(s), available = isAvailable(s), on = available && s.state === "on";
  const a = s?.attributes ?? {};
  const fallback = hexRgb(cfg.colour ?? "") ?? hexRgb(WARM_WHITE)!;
  const k = Number(a.color_temp_kelvin);
  const rgb: RGB | undefined = Array.isArray(a.rgb_color) && a.rgb_color.length >= 3 ? [a.rgb_color[0], a.rgb_color[1], a.rgb_color[2]] : undefined;
  const hsAttr: [number, number] | undefined = Array.isArray(a.hs_color) ? [Number(a.hs_color[0]), Number(a.hs_color[1]) / 100] : undefined;
  let mode: LightState["mode"] = "plain", glow = fallback;
  if ((a.color_mode === "color_temp" || (!caps.colour && caps.temp)) && k > 0) { mode = "temp"; glow = kelvinRgb(k); }
  else if (rgb && caps.colour) { mode = "colour"; glow = rgb; }
  else if (k > 0) { mode = "temp"; glow = kelvinRgb(k); }
  const [hue, sat] = hsAttr ?? rgbHs(glow);
  return { available, on, pct: on ? clamp(brightnessPct(s), 1, 100) : 0, mode, kelvin: k > 0 ? k : 2700, hue, sat, glow };
}

/** What the light is doing, in words: the swatch it's on, or the nearest name. */
export function headline(l: LightState): string {
  if (!l.available) return "Unavailable";
  if (!l.on) return "Off";
  if (l.mode === "temp") return WHITES.find((x) => isSelected(x, l))?.name ?? kelvinName(l.kelvin);
  if (l.mode === "colour") return COLOURS.find((x) => isSelected(x, l))?.name ?? hueName(l.hue, l.sat);
  return "On";
}
/** The line under the name: the headline, with the brightness when the light dims. */
export const status = (l: LightState, dimmable: boolean) => (l.on && dimmable ? `${headline(l)} · ${l.pct}%` : headline(l));

export function isSelected(p: Swatch, l: LightState): boolean {
  if (!l.on) return false;
  if (p.kelvin) return l.mode === "temp" && Math.abs(p.kelvin - l.kelvin) < 60;
  const rgb = p.colour ? hexRgb(p.colour) : undefined;
  if (!rgb || l.mode !== "colour") return false;
  const [h, s] = rgbHs(rgb), dh = Math.abs(h - l.hue);
  return Math.min(dh, 360 - dh) < 8 && Math.abs(s - l.sat) < 0.25;
}

/** Mini under 240px wide (or when chosen), else the 12 x 2 bar. */
export function pickLayout(cfg: HaloSingleLightConfig, w: number): "compact" | "mini" {
  if (cfg.layout === "mini") return "mini";
  if (cfg.layout === "compact" || cfg.layout === "full") return "compact";
  return w > 0 && w < 240 ? "mini" : "compact";
}

export const nameOf = (hass: HomeAssistant, cfg: HaloSingleLightConfig) =>
  cfg.name || (hass.states[cfg.entity]?.attributes.friendly_name as string | undefined) || cfg.entity.replace(/^light\./, "").replace(/_/g, " ");

/** Glow strength 0-1: 0 off, 0.4-1 with brightness (as on the Lights card). */
export const intensity = (on: boolean, dimmable: boolean, pct: number) => (!on ? 0 : dimmable ? 0.4 + 0.6 * (pct / 100) : 1);
