import { clock, fmtDate, fmtNum } from "../../shared/format";
import type { HomeAssistant } from "../../shared/types";

export interface NspUsageConfig {
  type: string;
  name?: string;
  /** The meter's sensor. Left out, the gas meter in Home Assistant's Energy dashboard. */
  entity?: string;
  /** Its cost sensor. Left out, the one the Energy dashboard uses. */
  cost?: string;
  /** Leave the standing charge out of the money view. */
  standing?: boolean;
  days?: number;
  /** What to start in; the switch then remembers the choice on each device. */
  unit?: "use" | "cost";
  colour?: string;
}

/** Statistics to draw, and the sensor that says how fresh they are when it isn't the same thing. */
export interface Meter { use: string; cost?: string; standing?: string; entity?: string }
interface GasSource { type: string; stat_energy_from: string; stat_cost?: string | null }

export const COLOURS: Record<string, string> = { blue: "#6aa3ff", green: "#4cc9a0", orange: "#ff8a3d", purple: "#a99bff", pink: "#f78fb6", teal: "#5fe0d4", yellow: "#f2b84a" };
export const colourOf = (c?: string) => COLOURS[c ?? "blue"] ?? c!;
export const daysOf = (c: NspUsageConfig) => Math.min(Math.max(Math.round(Number(c.days)) || 7, 3), 31);

export function startOfDay(t: number, offset = 0): number {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + offset);
  return d.getTime();
}

const METERED = /^(k?wh|mwh|m³|ft³|ccf)$/i;
/** A gas meter among the sensors, for when the Energy dashboard has none. Its cost is the sensor named alike, as Hildebrand Glow's are. */
export function guessMeter(hass: HomeAssistant): Meter | undefined {
  const use = Object.values(hass.states).find((s) => s.entity_id.startsWith("sensor.") && /^total/.test(s.attributes.state_class ?? "") && METERED.test(s.attributes.unit_of_measurement ?? "")
    && (s.attributes.device_class === "gas" || /(^|_)gas(_|$)/.test(s.entity_id.slice(7))))?.entity_id;
  return use ? { use, cost: costBeside(hass, use) } : undefined;
}
export function costBeside(hass: HomeAssistant, use: string): string | undefined {
  const id = use.replace(/usage|consumption/, "cost");
  return id !== use && hass.states[id] ? id : undefined;
}

/** HomeLab's gas meter keeps dated history of its own, which its sensor points to. */
function datedMeter(hass: HomeAssistant, id?: string): Meter | undefined {
  const s = id ? hass.states[id] : Object.values(hass.states).find((e) => e.entity_id.startsWith("sensor.") && e.attributes.use_statistic);
  return s?.attributes.use_statistic ? { use: s.attributes.use_statistic, cost: s.attributes.cost_statistic ?? undefined, standing: s.attributes.standing_statistic ?? undefined, entity: s.entity_id } : undefined;
}

/** The meter to draw: as set, else HomeLab's gas meter, else the Energy dashboard's gas, else a sensor that looks like one. */
export async function findMeter(hass: HomeAssistant, cfg: NspUsageConfig): Promise<Meter | undefined> {
  const dated = datedMeter(hass, cfg.entity);
  if (dated) return cfg.cost ? { ...dated, cost: cfg.cost, standing: undefined } : cfg.standing === false ? { ...dated, standing: undefined } : dated;
  if (cfg.entity && cfg.cost) return { use: cfg.entity, cost: cfg.cost };
  const ask = <T>(type: string) => hass.callWS<T>({ type }).catch(() => undefined);
  const [prefs, info] = await Promise.all([ask<{ energy_sources?: GasSource[] }>("energy/get_prefs"), ask<{ cost_sensors?: Record<string, string> }>("energy/info")]);
  const gas = prefs?.energy_sources?.filter((s) => s.type === "gas" && s.stat_energy_from) ?? [];
  const source = cfg.entity ? gas.find((s) => s.stat_energy_from === cfg.entity) : gas[0];
  const use = cfg.entity ?? source?.stat_energy_from;
  if (!use) { const g = guessMeter(hass); return g && { ...g, cost: cfg.cost ?? g.cost }; }
  return { use, cost: cfg.cost ?? source?.stat_cost ?? info?.cost_sensors?.[use] ?? costBeside(hass, use) };
}

type Row = { start: number | string; change?: number | null };
export interface Usage { days: number[]; use: Map<number, number>; cost?: Map<number, number>; standing?: Map<number, number>; unit: string }

/** Each day's use and cost from Home Assistant's long-term statistics. Undefined when it keeps none for this sensor. */
export async function loadUsage(hass: HomeAssistant, meter: Meter, count: number, now: number): Promise<Usage | undefined> {
  const ids = [meter.use, ...(meter.cost ? [meter.cost] : []), ...(meter.standing ? [meter.standing] : [])];
  const meta = await hass.callWS<{ statistic_id: string; statistics_unit_of_measurement?: string }[]>({ type: "recorder/get_statistics_metadata", statistic_ids: ids });
  const of = (id?: string) => meta.find((m) => m.statistic_id === id);
  if (!of(meter.use)) return undefined;
  const volume = !/wh$/i.test(of(meter.use)!.statistics_unit_of_measurement ?? "kWh");
  const days = Array.from({ length: count }, (_, i) => startOfDay(now, i - count + 1));
  const got = await hass.callWS<Record<string, Row[]>>({ type: "recorder/statistics_during_period", start_time: new Date(days[0]).toISOString(), statistic_ids: ids, period: "day", types: ["change"], units: { energy: "kWh", volume: "m³" } });
  const byDay = (id: string) => {
    const m = new Map<number, number>();
    for (const r of got?.[id] ?? []) {
      if (r.change == null) continue;
      const d = startOfDay(typeof r.start === "number" ? r.start : Date.parse(r.start));
      m.set(d, (m.get(d) ?? 0) + Math.max(r.change, 0));
    }
    return m;
  };
  const cost = meter.cost && of(meter.cost) ? byDay(meter.cost) : undefined, standing = cost && meter.standing && of(meter.standing) ? byDay(meter.standing) : undefined;
  // The money of a day is its gas and its standing charge.
  standing?.forEach((v, d) => cost!.set(d, (cost!.get(d) ?? 0) + v));
  return { days, use: byDay(meter.use), cost, standing, unit: volume ? "m³" : "kWh" };
}

/** The mean of the full days, so today's part-day doesn't pull it down. */
export function average(days: number[], values: Map<number, number>, now: number): number | undefined {
  const full = days.filter((d) => d < startOfDay(now) && values.has(d));
  return full.length ? full.reduce((a, d) => a + values.get(d)!, 0) / full.length : undefined;
}
export const total = (days: number[], values: Map<number, number>) => days.reduce((a, d) => a + (values.get(d) ?? 0), 0);

export function niceMax(v: number): number {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  return ([1, 2, 2.5, 5].find((m) => m * p >= v) ?? 10) * p;
}

export function dayName(d: number, now: number): string {
  if (d === startOfDay(now)) return "Today";
  if (d === startOfDay(now, -1)) return "Yesterday";
  return fmtDate(new Date(d), { weekday: "short", day: "numeric", month: "short" }).replace(",", "");
}

/** How far the readings reach: "Fri 25 Dec, 13:30". */
export function reachText(t: number): string {
  const end = startOfDay(t) === t, d = new Date(end ? t - 1 : t), date = fmtDate(d, { weekday: "short", day: "numeric", month: "short" }).replace(",", "");
  return end ? `End of ${date}` : `${date}, ${clock(t)}`;
}

/** When the reading last changed, in the length the width allows: "New data today 14:32", "Today 14:32", "14:32". */
export function arrivedText(t: number, now: number, width: number): string {
  const today = t >= startOfDay(now), date = fmtDate(new Date(t), { day: "numeric", month: "short" });
  if (width < 300) return today ? clock(t) : date;
  const when = `${today ? "Today" : t >= startOfDay(now, -1) ? "Yesterday" : date} ${clock(t)}`;
  return width < 400 ? when : `New data ${/^[TY]/.test(when) && t >= startOfDay(now, -1) ? when[0].toLowerCase() + when.slice(1) : when}`;
}

export const amount = (v: number) => fmtNum(v, v >= 100 ? 0 : v >= 10 ? 1 : 2, { group: true });
export function money(hass: HomeAssistant, v: number): string {
  return new Intl.NumberFormat(hass.locale?.language, { style: "currency", currency: hass.config?.currency ?? "GBP", currencyDisplay: "narrowSymbol" }).format(v);
}
export const currencySign = (hass: HomeAssistant) => money(hass, 0).replace(/[\d.,\s\u00a0]/g, "") || "£";
