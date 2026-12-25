import type { HomeAssistant } from "../../shared/types";
import { readValue } from "../entity/logic";

/** One sensor per reading, so any station's integration works. Every one is optional. */
export interface NspWeatherConfig {
  type: string;
  name?: string;
  /** Where the wind comes from: degrees (0 = north) or text such as "SW". */
  wind_direction?: string;
  wind_speed?: string;
  wind_gust?: string;
  rain_today?: string;
  rain_rate?: string;
  temperature?: string;
  humidity?: string;
  pressure?: string;
  /** Optional text or number for the pressure's trend, such as "steady" or +0.4. */
  pressure_trend?: string;
}

export type WeatherPart = "direction" | "wind" | "rain" | "air";
export interface WeatherRow { part: WeatherPart; entity?: string; value: string; unit: string; detail: string; rotate?: number; /** The air's detail in two parts, for a card wide enough to have the pressure in its title bar. */ humidity?: string; pressure?: string }

const POINTS = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
export const compassPoint = (deg: number) => POINTS[Math.round((((deg % 360) + 360) % 360) / 22.5) % 16];
const POINT_DEG = Object.fromEntries(POINTS.map((p, i) => [p, i * 22.5]));

export const weatherEntities = (c: NspWeatherConfig) =>
  [c.wind_direction, c.wind_speed, c.wind_gust, c.rain_today, c.rain_rate, c.temperature, c.humidity, c.pressure, c.pressure_trend].filter((e): e is string => !!e);

export function weatherRows(hass: HomeAssistant, c: NspWeatherConfig): WeatherRow[] {
  const read = (e?: string) => (e ? readValue(hass, hass.states[e], { entity: e }) : undefined);
  const txt = (r?: { value: string; unit: string }) => (!r || r.value === "–" ? "" : `${r.value}${r.unit && r.unit !== "%" && !r.unit.startsWith("°") ? " " : ""}${r.unit}`);

  // Direction: a number of degrees, or a compass point as text
  const dEnt = c.wind_direction, dState = dEnt ? hass.states[dEnt]?.state : undefined;
  const dNum = dState !== undefined && dState !== "" && Number.isFinite(Number(dState)) ? Number(dState) : undefined;
  const dText = dNum !== undefined ? compassPoint(dNum) : dState && !/^(unknown|unavailable)$/.test(dState) ? dState.toUpperCase() : "–";
  const dDeg = dNum ?? POINT_DEG[dText];
  const direction: WeatherRow = { part: "direction", entity: dEnt, value: dText, unit: "", detail: dNum !== undefined ? `from ${Math.round(dNum)}°` : "", rotate: dDeg === undefined ? undefined : (dDeg + 180) % 360 };

  const speed = read(c.wind_speed), gust = read(c.wind_gust);
  const wind: WeatherRow = { part: "wind", entity: c.wind_speed ?? c.wind_gust, value: speed?.value ?? "–", unit: speed?.unit ?? "", detail: txt(gust) ? `Gust ${txt(gust)}` : "" };

  const today = read(c.rain_today), rate = read(c.rain_rate);
  const rain: WeatherRow = { part: "rain", entity: c.rain_today ?? c.rain_rate, value: today?.value ?? "–", unit: today?.unit ?? "", detail: txt(rate) ? `Now ${txt(rate)}` : "" };

  const temp = read(c.temperature), hum = read(c.humidity), pres = read(c.pressure);
  const trendState = c.pressure_trend ? hass.states[c.pressure_trend]?.state : undefined;
  const trendNum = trendState !== undefined && Number.isFinite(Number(trendState)) ? Number(trendState) : undefined;
  const trend = trendNum !== undefined ? (Math.abs(trendNum) < 0.5 ? "steady" : trendNum > 0 ? "rising" : "falling")
    : trendState && !/^(unknown|unavailable)$/.test(trendState) ? trendState.toLowerCase() : "";
  const air: WeatherRow = { part: "air", entity: c.temperature ?? c.humidity ?? c.pressure, value: temp?.value ?? "–", unit: temp?.unit ?? "",
    humidity: txt(hum), pressure: [txt(pres), trend].filter(Boolean).join(", "), detail: "" };
  air.detail = [air.humidity, air.pressure].filter(Boolean).join(" · ");

  return [direction, wind, rain, air];
}
