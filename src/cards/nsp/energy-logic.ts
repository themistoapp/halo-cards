import type { HaloEnergyConfig, HomeAssistant } from "../../shared/types";
import { buildModel, kw, type Model } from "../energy/logic";

/** The same entities and options as the Halo Energy card, so its YAML can be copied across. */
export type NspEnergyConfig = HaloEnergyConfig;

export interface NspEnergyReading { key: "solar" | "grid" | "house"; label: string; value: string; unit: string; live: boolean; entity: string }
export interface NspEnergyView {
  available: boolean;
  /** Charge, 0-100. */
  soc?: number;
  status: string;
  detail: string;
  /** Colour of the light strip: green charging or idle, white supplying the house, amber at the reserve. */
  strip: "good" | "ink" | "warn";
  held: boolean;
  readings: NspEnergyReading[];
  reserve: Model["reserve"];
  mode: Model["mode"];
}

/** Watts up to 999, then kW with one decimal. */
export function power(v: number): [string, string] {
  const w = Math.round(Math.abs(v) * 1000);
  return w < 1000 ? [String(w), "W"] : [(w / 1000).toFixed(1), "kW"];
}

/** reserveNow: a reserve just set here that Home Assistant has not confirmed yet. */
export function nspEnergyView(hass: HomeAssistant, cfg: NspEnergyConfig, reserveNow?: number): NspEnergyView {
  const m = buildModel(hass, cfg), st = (id?: string) => (id ? hass.states[id] : undefined), idle = (cfg.idle_watts ?? 10) / 1000;
  const flip = (v: number | undefined, f?: boolean) => (v === undefined ? undefined : f ? -v : v);
  const bat = flip(kw(st(cfg.battery_power)), cfg.battery_invert), grid = flip(kw(st(cfg.grid_power)), cfg.grid_invert);
  const charging = bat !== undefined && bat <= -idle, supplying = bat !== undefined && bat >= idle;
  const reserve = reserveNow ?? m.reserve?.value, low = m.soc !== undefined && reserve !== undefined && m.soc <= reserve;
  const held = low && !charging && !supplying;
  const readings: NspEnergyReading[] = [];
  const add = (key: NspEnergyReading["key"], label: string, v: number | undefined, entity?: string) => {
    if (v === undefined || !entity) return;
    const [value, unit] = power(v);
    readings.push({ key, label, value, unit, live: Math.abs(v) >= idle, entity });
  };
  add("solar", "Solar", kw(st(cfg.solar_power)), cfg.solar_power);
  add("grid", grid === undefined || Math.abs(grid) < idle ? "Grid" : grid < 0 ? "To grid" : "From grid", grid, cfg.grid_power);
  add("house", "House", kw(st(cfg.home_power)), cfg.home_power);
  const available = m.soc !== undefined || bat !== undefined;
  const wanted = !!(cfg.battery_soc || cfg.battery_power);
  return {
    available, soc: m.soc, held, readings, reserve: m.reserve, mode: m.mode,
    status: !available ? (wanted ? "Unavailable" : "") : charging ? "Charging" : supplying ? "Discharging" : held ? "At reserve" : bat === undefined ? "Charge" : "Idle",
    detail: charging || supplying ? power(bat!).join(" ") : held ? "Holding for backup" : "",
    strip: low ? "warn" : supplying ? "ink" : "good",
  };
}

