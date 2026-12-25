import type { HomeAssistant } from "../../shared/types";
import { readValue } from "../entity/logic";
import { lasted } from "../services/logic";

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
  temperature_high?: string;
  temperature_low?: string;
  /** The station's Wi-Fi signal in dBm. */
  wifi?: string;
  /** How long it has been running: a duration, or the time it started. */
  uptime?: string;
  /** When it last sent a reading. */
  last_reading?: string;
  /** The software it runs. */
  version?: string;
}

export type WeatherPart = "temperature" | "humidity" | "pressure" | "wind" | "gust" | "rain";
export interface WeatherRow { part: WeatherPart; label: string; entity: string; value: string; unit: string; detail: string; /** Which way the wind blows, or the pressure is heading, in degrees from north. */ rotate?: number }
export interface StationState { online: boolean; /** Its uptime, last reading and Wi-Fi, as far as they are known. */ status: { label: string; value: string; bad?: boolean }[] }

const POINTS = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
export const compassPoint = (deg: number) => POINTS[Math.round((((deg % 360) + 360) % 360) / 22.5) % 16];
const POINT_DEG = Object.fromEntries(POINTS.map((p, i) => [p, i * 22.5]));

const READINGS = ["wind_direction", "wind_speed", "wind_gust", "rain_today", "rain_rate", "temperature", "humidity", "pressure", "pressure_trend", "temperature_high", "temperature_low", "wifi", "uptime", "last_reading", "version"] as const;
export const weatherEntities = (c: NspWeatherConfig) => READINGS.map((k) => c[k]).filter((e): e is string => !!e);

/** The HomeLab integration's own names for the readings that needn't be chosen. */
const FOUND: Record<string, (typeof READINGS)[number]> = { high_today: "temperature_high", low_today: "temperature_low", last_reading: "last_reading", wifi_signal: "wifi", uptime: "uptime", version: "version", pressure_trend: "pressure_trend" };
/** Fills in what a HomeLab station also has, from the device its temperature belongs to. */
export function withStation(hass: HomeAssistant, c: NspWeatherConfig): NspWeatherConfig {
  const all = (hass.entities ?? {}) as Record<string, { device_id?: string; translation_key?: string; platform?: string }>;
  const own = c.temperature ? all[c.temperature] : undefined;
  if (own?.platform !== "homelab" || !own.device_id) return c;
  const found: Partial<NspWeatherConfig> = {};
  for (const [id, e] of Object.entries(all)) { const k = e.device_id === own.device_id ? FOUND[e.translation_key ?? ""] : undefined; if (k) found[k] = id; }
  return { ...found, ...c };
}

const known = (s?: string) => s !== undefined && s !== "" && !/^(unknown|unavailable)$/.test(s);
const numeric = (s?: string) => (known(s) && Number.isFinite(Number(s)) ? Number(s) : undefined);
const HOURS: Record<string, number> = { s: 1 / 3600, min: 1 / 60, h: 1, d: 24 };

/** How the station itself is doing. */
export function stationState(hass: HomeAssistant, c: NspWeatherConfig, now: number): StationState {
  const st = (e?: string) => (e ? hass.states[e] : undefined);
  const main = [c.temperature, c.humidity, c.pressure, c.wind_speed, c.rain_today].filter(Boolean);
  const read = Date.parse(st(c.last_reading)?.state ?? ""), age = now - read;
  const online = !main.length || main.some((e) => known(st(e)?.state));
  const status: StationState["status"] = [];
  const u = st(c.uptime), n = numeric(u?.state);
  const ran = n !== undefined ? n * (HOURS[u!.attributes.unit_of_measurement ?? "h"] ?? 1) * 3_600_000 : now - Date.parse(u?.state ?? "");
  if (online && ran >= 0) status.push({ label: "Uptime", value: lasted(ran) });
  if (age >= 0) status.push({ label: "Last reading", value: age < 120_000 ? "Just now" : `${lasted(age)} ago`, bad: !online });
  const dbm = online ? numeric(st(c.wifi)?.state) : undefined;
  if (dbm !== undefined) status.push({ label: "Wi-Fi", value: `${dbm} dBm` });
  const version = online ? st(c.version)?.state : undefined;
  if (known(version)) status.push({ label: "Version", value: version! });
  return { online, status };
}

/** One per reading that is set, in this order. */
export function weatherRows(hass: HomeAssistant, c: NspWeatherConfig): WeatherRow[] {
  const read = (e?: string) => (e ? readValue(hass, hass.states[e], { entity: e }) : undefined);
  const txt = (e?: string) => { const r = read(e); return !r || r.value === "–" ? "" : `${r.value}${r.unit.startsWith("°") ? "°" : r.unit === "%" ? "%" : r.unit ? ` ${r.unit}` : ""}`; };
  const rows: WeatherRow[] = [];
  const add = (part: WeatherPart, label: string, entity: string | undefined, detail = "", rotate?: number) => {
    const r = read(entity);
    if (entity) rows.push({ part, label, entity, value: r?.value ?? "–", unit: r && r.value !== "–" ? r.unit : "", detail, rotate });
  };
  const hi = txt(c.temperature_high), lo = txt(c.temperature_low);
  add("temperature", "Temperature", c.temperature, hi && lo ? `${lo.replace("°", "")}–${hi}` : hi ? `High ${hi}` : lo ? `Low ${lo}` : "Temperature");
  add("humidity", "Humidity", c.humidity, "Humidity");

  const change = c.pressure_trend ? hass.states[c.pressure_trend]?.state : undefined, n = numeric(change);
  const trend = n !== undefined ? (Math.abs(n) < 0.5 ? "steady" : n > 0 ? "rising" : "falling") : known(change) ? change!.toLowerCase() : "";
  add("pressure", "Pressure", c.pressure, trend ? trend[0].toUpperCase() + trend.slice(1) : "Pressure");

  // Direction: a number of degrees, or a compass point as text.
  const from = c.wind_direction ? hass.states[c.wind_direction]?.state : undefined, deg = numeric(from);
  const point = deg !== undefined ? compassPoint(deg) : known(from) ? from!.toUpperCase() : "", angle = deg ?? POINT_DEG[point];
  add("wind", "Wind", c.wind_speed ?? c.wind_direction, point || "Wind", angle === undefined ? undefined : (angle + 180) % 360);
  add("gust", "Gust", c.wind_gust, "Gust");
  const rate = c.rain_rate ? numeric(hass.states[c.rain_rate]?.state) : undefined;
  add("rain", "Rain", c.rain_today ?? c.rain_rate, c.rain_today ? (rate ? txt(c.rain_rate) : "Rain today") : "Rain now");
  return rows;
}
