import "../src/index";
import { VERSION } from "../src/version";
import { MDI } from "./mdi-sample";
import { agilePreset, solarPreset } from "../src/cards/graph/logic";
import type { HomeAssistant } from "../src/shared/types";

// Browser-only mock of Home Assistant: static states, a synthetic history, and a gallery of every card and size.
if (!customElements.get("ha-icon")) customElements.define("ha-icon", class extends HTMLElement {
  private _i = "";
  set icon(v: string) { this._i = v; this._draw(); }
  get icon() { return this._i; }
  connectedCallback() { this.style.cssText = "display:inline-flex;width:var(--mdc-icon-size,20px);height:var(--mdc-icon-size,20px)"; this._draw(); }
  private _draw() { const d = MDI[this._i] ?? MDI["mdi:palette"]; (this.shadowRoot ?? this.attachShadow({ mode: "open" })).innerHTML = `<svg viewBox="0 0 24 24" width="100%" height="100%" fill="currentColor"><path d="${d}"/></svg>`; }
});
// Home Assistant's own ha-card gives every card its rounded corners, a 1px border and the card colour; the cards' own styles win over these.
if (!customElements.get("ha-card")) customElements.define("ha-card", class extends HTMLElement {
  constructor() { super(); this.attachShadow({ mode: "open" }).innerHTML = `<style>:host{display:block;border-radius:var(--ha-card-border-radius,12px);border:1px solid var(--ha-card-border-color,var(--divider-color,#e0e0e0));background:var(--ha-card-background,var(--card-background-color,#fff))}</style><slot></slot>`; }
});
const q = new URLSearchParams(location.search);
const only = q.get("only");
// ?now=14:05 pins the clock so solar screenshots are repeatable.
const pin = q.get("now");
if (pin) {
  const RealDate = Date, [hh, mm] = pin.split(":").map(Number), t = new RealDate(); t.setHours(hh, mm, 0, 0);
  const off = t.getTime() - RealDate.now();
  (globalThis as any).Date = class extends RealDate {
    constructor(...a: any[]) { if (a.length === 0) super(RealDate.now() + off); else super(...(a as [any])); }
    static override now() { return RealDate.now() + off; }
  };
}
const now = new Date().toISOString();
/** The next time the clock reads hh:mm (sun.sun's next_rising and next_setting). */
const sunNext = (hh: number, mm: number) => { const d = new Date(); d.setHours(hh, mm, 0, 0); if (d.getTime() <= Date.now()) d.setDate(d.getDate() + 1); return d.toISOString(); };
const e = (id: string, state: string, attributes: Record<string, unknown> = {}) => [id, { entity_id: id, state, attributes, last_updated: now, last_changed: now }] as const;

function art(c1: string, c2: string) {
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const g = c.getContext("2d")!; const grad = g.createLinearGradient(0, 0, 64, 64);
  grad.addColorStop(0, c1); grad.addColorStop(1, c2); g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  return c.toDataURL();
}

const FEATS = 1 | 4 | 8 | 16 | 32 | 512 | 16384 | 32768 | 262144;
function states(over: Record<string, ReturnType<typeof e>[1]> = {}) {
  return {
    ...Object.fromEntries([
      e("sensor.solar_power", "820", { unit_of_measurement: "W" }), e("sensor.solar_today", "5.4", { unit_of_measurement: "kWh" }),
      e("sensor.solar_forecast", "9.1", { unit_of_measurement: "kWh" }), e("sensor.soc", "62", { unit_of_measurement: "%" }),
      e("sensor.battery_power", "350", { unit_of_measurement: "W" }), e("sensor.grid_power", "630", { unit_of_measurement: "W" }),
      e("sensor.grid_cost", "1.59", { unit_of_measurement: "£" }), e("sensor.home_power", "1800", { unit_of_measurement: "W", device_class: "power", state_class: "measurement" }),
      e("number.reserve", "65", { min: 0, max: 100, step: 5 }), e("select.mode", "Self-powered", { options: ["Self-powered", "AI"] }),
      e("media_player.lounge", "playing", { friendly_name: "Living room", supported_features: FEATS, media_title: "Sample track title", media_artist: "Sample artist", media_album_name: "Sample album", media_duration: 238, media_position: 102, media_position_updated_at: now, volume_level: 0.34, entity_picture: q.has("red") ? art("#d4202a", "#7a0f16") : art("#f2a03d", "#e0407a"), group_members: ["media_player.lounge", "media_player.kitchen"], repeat: "all" }),
      e("media_player.kitchen", "playing", { friendly_name: "Kitchen", supported_features: FEATS }),
      e("media_player.bedroom", "idle", { friendly_name: "Bedroom", supported_features: FEATS }),
      e("media_player.study", "idle", { friendly_name: "Study", supported_features: FEATS, volume_level: 0.4 }),
      e("sensor.sonos_favorites", "5", { items: { a: "Morning Mix", b: "Chill Evenings", c: "Radio 6", d: "Jazz Classics", e: "Focus" } }),
      e("sensor.fuel", "32", { unit_of_measurement: "L" }), e("sensor.petrol_range", "312", { unit_of_measurement: "mi" }), e("sensor.petrol_odo", "24310", { unit_of_measurement: "mi" }),
      e("binary_sensor.kitchen_motion", "on", { device_class: "motion" }), e("sensor.kitchen_motion_battery", "14", { unit_of_measurement: "%", device_class: "battery" }), e("switch.kitchen_hold", "off"),
      e("sensor.hall_motion_battery", "82", { unit_of_measurement: "%", device_class: "battery" }), e("switch.hall_hold", "on"),
      e("lock.m140i", "locked"), e("switch.spa_filter", "on", { friendly_name: "Spa filter" }), e("update.halo_cards_update", "off", { title: "Halo Cards", installed_version: VERSION, latest_version: VERSION }), e("update.halo_new", "on", { title: "Halo Cards", installed_version: VERSION, latest_version: "9.9.0" }), e("update.halo_busy", "on", { title: "Halo Cards", installed_version: VERSION, latest_version: "9.9.0", in_progress: 60 }), e("update.halo_done", "off", { title: "Halo Cards", installed_version: "9.9.0", latest_version: "9.9.0" }), e("sensor.office_co2", "912", { friendly_name: "Office CO₂", unit_of_measurement: "ppm", device_class: "carbon_dioxide", state_class: "measurement" }), e("sensor.office_temp", "21.4", { friendly_name: "Temp", unit_of_measurement: "°C" }), e("sensor.office_humidity", "48", { friendly_name: "Humidity", unit_of_measurement: "%" }), e("sensor.ws_dir", "45", { unit_of_measurement: "°" }), e("sensor.ws_speed", "7.9", { unit_of_measurement: "km/h" }), e("sensor.ws_gust", "20.0", { unit_of_measurement: "km/h" }), e("sensor.ws_rain_today", "0.0", { unit_of_measurement: "mm" }), e("sensor.ws_rain_rate", "0.0", { unit_of_measurement: "mm/h" }), e("sensor.ws_temp", "14.2", { unit_of_measurement: "°C" }), e("sensor.ws_humidity", "80", { unit_of_measurement: "%" }), e("sensor.ws_pressure", "1022", { unit_of_measurement: "hPa" }), e("sensor.ws_trend", "0.0"), e("sensor.eco_battery", "64", { friendly_name: "EcoFlow", unit_of_measurement: "%", device_class: "battery" }), e("number.eco_min", "6", { unit_of_measurement: "%" }), e("number.eco_max", "90", { unit_of_measurement: "%" }), e("number.eco_reserve", "30", { unit_of_measurement: "%" }), e("sensor.water_tank", "68", { friendly_name: "Water tank", unit_of_measurement: "%" }), e("sensor.water_litres", "340", { friendly_name: "Volume", unit_of_measurement: "L" }), e("update.edf_update", "off", { title: "EDF", friendly_name: "EDF update", installed_version: "1.5.0", latest_version: "1.5.0" }), e("update.octopus_update", "on", { title: "Octopus Energy", installed_version: "13.2.0", latest_version: "13.4.1" }), e("event.driveway_vehicle", new Date(Date.now() - 2 * 60_000).toISOString(), { friendly_name: "Driveway Vehicle", event_type: "vehicle_detected", event_id: "p5", license_plate: "AB12CDE", confidence: 94, attributes: { color: { val: "white", confidence: 90 }, vehicleType: { val: "hatchback", confidence: 88 } } }), e("switch.spa_bubbles", "off", { friendly_name: "Spa bubbles" }), e("lock.spa_panel", "unlocked", { friendly_name: "Spa panel" }), e("device_tracker.m140i", "home"), e("zone.home", "0", { friendly_name: "Home" }),
      e("sensor.van_soc", "64", { unit_of_measurement: "%" }), e("sensor.van_range", "148", { unit_of_measurement: "mi" }), e("sensor.van_odo", "18902", { unit_of_measurement: "mi" }),
      e("binary_sensor.van_charging", "on"), e("device_tracker.van", "depot"),
      e("scene.movie", "2026-10-12T19:00:00Z", { friendly_name: "Movie", icon: "mdi:movie-open" }), e("scene.relax", "2026-10-12T18:00:00Z", { friendly_name: "Relax", icon: "mdi:sofa" }),
      e("scene.bright", "2026-10-12T08:00:00Z", { friendly_name: "Bright", icon: "mdi:white-balance-sunny" }), e("scene.night", "2026-10-12T22:00:00Z", { friendly_name: "Night", icon: "mdi:weather-night" }),
      e("climate.hallway", "heat", { friendly_name: "Hallway", hvac_modes: ["heat", "cool", "heat_cool", "off"], hvac_action: "heating", current_temperature: 19.4, temperature: 22, min_temp: 9, max_temp: 32, target_temp_step: 0.5, current_humidity: 48, preset_modes: ["none", "eco"], preset_mode: "eco" }),
      e("climate.cooling", "cool", { friendly_name: "Hallway", hvac_modes: ["heat", "cool", "heat_cool", "off"], hvac_action: "cooling", current_temperature: 24.1, temperature: 21, min_temp: 9, max_temp: 32, current_humidity: 52 }),
      e("climate.idle", "heat", { friendly_name: "Hallway", hvac_modes: ["heat", "cool", "heat_cool", "off"], hvac_action: "idle", current_temperature: 21.5, temperature: 21, min_temp: 9, max_temp: 32, current_humidity: 47 }),
      e("climate.off", "off", { friendly_name: "Hallway", hvac_modes: ["heat", "cool", "heat_cool", "off"], hvac_action: "off", current_temperature: 20.5, temperature: 21, min_temp: 9, max_temp: 32, current_humidity: 47 }),
      e("climate.range", "heat_cool", { friendly_name: "Hallway", hvac_modes: ["heat", "cool", "heat_cool", "off"], hvac_action: "heating", current_temperature: 18.7, target_temp_low: 19.5, target_temp_high: 24, min_temp: 9, max_temp: 32, current_humidity: 50 }),
      e("sensor.lounge_temperature", "17.3", { friendly_name: "Lounge", unit_of_measurement: "°C", device_class: "temperature" }),
      e("sensor.office_co2", "870", { friendly_name: "Office CO₂", unit_of_measurement: "ppm" }),
      e("switch.kettle", "on", { friendly_name: "Kettle" }), e("binary_sensor.front_door", "on", { friendly_name: "Front door", device_class: "door" }),
      e("binary_sensor.hall_motion", "off", { friendly_name: "Hallway motion", device_class: "motion" }), e("light.garage", "unavailable", { friendly_name: "Garage" }),
      e("switch.fan", "off", { friendly_name: "Bedroom fan", icon: "mdi:fan" }), e("binary_sensor.back_door", "off", { friendly_name: "Back door", device_class: "door" }),
      e("sun.sun", new Date().getHours() * 60 + new Date().getMinutes() >= 448 && new Date().getHours() * 60 + new Date().getMinutes() < 1081 ? "above_horizon" : "below_horizon", { next_rising: sunNext(7, 28), next_setting: sunNext(18, 1) }),
      e("event.agile_today", "2026-10-12T00:00:00Z", { rates: agileRates(0, false) }), e("event.agile_tomorrow", "2026-10-13T00:00:00Z", { rates: agileRates(1, true) }),
      e("sensor.pv_total", String(Math.round(solarAct(new Date().getHours() + new Date().getMinutes() / 60) * 1000)), { friendly_name: "PV total", unit_of_measurement: "W", device_class: "power" }),
      e("weather.home", "partlycloudy", { friendly_name: "Swindon", temperature: 14.4, humidity: 72, pressure: 1008.3, pressure_unit: "hPa", wind_speed: 22.4, wind_speed_unit: "km/h", wind_bearing: 225, cloud_coverage: 48, dew_point: 9.1, supported_features: 3 }),
      e("weather.rain", "rainy", { friendly_name: "Swindon", temperature: 11.2, humidity: 91, pressure: 998, pressure_unit: "hPa", wind_speed: 30, wind_speed_unit: "km/h", wind_bearing: 250, supported_features: 3 }),
      e("weather.night", "clear-night", { friendly_name: "Swindon", temperature: 8.6, humidity: 80, pressure: 1016, pressure_unit: "hPa", wind_speed: 8, wind_speed_unit: "km/h", wind_bearing: 20, supported_features: 3 }),
      e("weather.nofc", "sunny", { friendly_name: "Swindon", temperature: 21, humidity: 40, supported_features: 0 }),
      e("light.pendant", "on", { friendly_name: "Pendant", supported_color_modes: ["color_temp"], color_mode: "color_temp", color_temp_kelvin: 2700, brightness: 230 }),
      e("light.downlight", "on", { friendly_name: "Downlights", supported_color_modes: ["color_temp"], color_mode: "color_temp", color_temp_kelvin: 4000, brightness: 140 }),
      e("light.shelf", "on", { friendly_name: "Shelf bar", supported_color_modes: ["rgb"], color_mode: "rgb", rgb_color: [255, 90, 160], brightness: 200 }),
      e("light.tower", "on", { friendly_name: "Corner bar", supported_color_modes: ["rgb"], color_mode: "rgb", rgb_color: [70, 140, 255], brightness: 255 }),
      e("light.hall", "off", { friendly_name: "Hall", supported_color_modes: ["color_temp"] }),
      e("light.lamp", "on", { friendly_name: "Lamp", supported_color_modes: ["onoff"] }),
      e("light.dining", "on", { friendly_name: "Dining pendant", supported_color_modes: ["color_temp", "hs"], color_mode: "color_temp", color_temp_kelvin: 2700, rgb_color: [255, 167, 87], brightness: 204, min_color_temp_kelvin: 2200, max_color_temp_kelvin: 6500 }),
      e("light.garden", "on", { friendly_name: "Garden path", supported_color_modes: ["hs"], color_mode: "hs", hs_color: [168, 75], rgb_color: [64, 255, 223], brightness: 150 }),
      e("light.hallway", "on", { friendly_name: "Hallway downlights", supported_color_modes: ["brightness"], color_mode: "brightness", brightness: 190 }),
      e("light.front", "off", { friendly_name: "Front door", supported_color_modes: ["color_temp"], min_color_temp_kelvin: 2200, max_color_temp_kelvin: 6500 }),
      e("calendar.family", "off", { friendly_name: "Family" }), e("calendar.work", "off", { friendly_name: "Work" }), e("calendar.school", "off", { friendly_name: "School" }),
      e("sensor.recycling_next", dayIso(1), { friendly_name: "Recycling" }), e("sensor.waste_next", "in 8 days", { friendly_name: "Waste", daysTo: 8 }),
    ]),
    ...over,
  };
}

const shape: Record<string, (x: number) => number> = {
  "sensor.office_co2": (x) => 620 + 180 * Math.sin(x * 12) + (x > 0.55 && x < 0.72 ? 260 : 0), "sensor.solar_power": (x) => Math.max(0, Math.sin(x * Math.PI)) * 1100, "sensor.soc": (x) => 30 + x * 32,
  "sensor.battery_power": (x) => 200 + Math.sin(x * 9) * 150, "sensor.grid_power": (x) => 900 - x * 300 + Math.sin(x * 12) * 120,
  "sensor.home_power": (x) => 1400 + Math.sin(x * 7) * 500,
};


const solarFc = (day: number, peak: number, dip: number) => (t: number) => t < 7.2 || t > 17.9 ? 0 : peak * Math.sin(Math.PI * (t - 7.2) / 10.7) ** 1.5 * (1 - dip * Math.exp(-(((t - 11) / 0.9) ** 2)));
const solarAct = (t: number) => solarFc(0, 1, 0)(t) * (0.9 - 0.4 * Math.exp(-(((t - 10.3) / 0.7) ** 2)) + 0.12 * Math.exp(-(((t - 13) / 1.2) ** 2)));
// Agile: 48 half-hour slots in £/kWh with an overnight dip and a 16:00-19:00 peak; tomorrow dips negative at 03:00.
function agileRates(plusDays: number, negative: boolean) {
  const d0 = new Date(); d0.setHours(0, 0, 0, 0); d0.setDate(d0.getDate() + plusDays);
  return Array.from({ length: 48 }, (_, i) => {
    const t = i / 2, start = new Date(d0.getTime() + i * 1_800_000), end = new Date(start.getTime() + 1_800_000);
    let p = 17 + 6 * Math.sin((t - 6) / 24 * 2 * Math.PI) - 8 * Math.exp(-(((t - 3.5) / 2) ** 2)) + 22 * Math.exp(-(((t - 17.5) / 1.4) ** 2)) + 4 * Math.exp(-(((t - 8) / 1) ** 2));
    if (negative) p -= 20 * Math.exp(-(((t - 3) / 1.1) ** 2));
    return { start: start.toISOString(), end: end.toISOString(), value_inc_vat: Math.round(p * 100) / 10000, is_capped: false };
  });
}
function solarForecast() {
  const out: Record<string, number> = {};
  for (const [day, peak, dip] of [[0, 1, 0], [1, 0.9, 0.3]] as const) {
    const f = solarFc(day, peak, dip);
    for (let h = 7; h <= 17; h++) { let wh = 0; for (let i = 0; i < 20; i++) wh += f(h + (i + 0.5) / 20) * 1000 / 20; const d = new Date(); d.setHours(h, 0, 0, 0); d.setDate(d.getDate() + day); out[d.toISOString()] = Math.round(wh); }
  }
  return { entry1: { wh_hours: out } };
}

const CONDS = ["partlycloudy", "partlycloudy", "sunny", "cloudy", "rainy", "rainy", "pouring", "cloudy", "sunny", "sunny"];
function forecast(kind: string, night = false) {
  const t = new Date(); t.setMinutes(0, 0, 0);
  if (kind === "hourly") return Array.from({ length: 24 }, (_, i) => { const d = new Date(t.getTime() + i * 3600e3); const c = CONDS[i % CONDS.length]; return { datetime: d.toISOString(), condition: night && c === "sunny" ? "clear-night" : c, temperature: 14 + Math.round(Math.sin(i / 3) * 3), is_daytime: !night, precipitation_probability: c === "pouring" ? 90 : c === "rainy" ? 70 : c === "cloudy" ? 20 : 5 }; });
  const d0 = new Date(); d0.setHours(12, 0, 0, 0);
  const days: [string, number, number][] = [["partlycloudy", 16, 9], ["rainy", 13, 8], ["pouring", 12, 7], ["sunny", 14, 6], ["cloudy", 15, 8], ["rainy", 13, 9], ["sunny", 17, 7]];
  return days.map(([condition, temperature, templow], i) => ({ datetime: new Date(d0.getTime() + i * 86400e3).toISOString(), condition, temperature, templow }));
}

// Today card: calendars relative to today, and a bin date.
const at = (plus: number, h: number, m = 0) => { const d = new Date(); d.setHours(h, m, 0, 0); d.setDate(d.getDate() + plus); return d.toISOString(); };
function dayIso(plus: number) { const d = new Date(); d.setDate(d.getDate() + plus); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; }
function calendarEvents(id: string) {
  const ev = (summary: string, p: number, h: number, m: number, h2: number, m2: number, location?: string) => ({ summary, location, start: { dateTime: at(p, h, m) }, end: { dateTime: at(p, h2, m2) } });
  if (id === "calendar.family") return [ev("Dentist, Sarah", 0, 13, 0, 14, 0, "Hart Dental, Bath Road"), ev("Swimming lesson", 0, 17, 30, 18, 30, "Leisure centre"), ev("Boiler service", 1, 10, 0, 12, 0, "Engineer arrives between 10 and 12"), { summary: "Mum's birthday", start: { date: dayIso(0) }, end: { date: dayIso(1) } }];
  if (id === "calendar.school") return [ev("School drop-off", 0, 8, 15, 8, 45, "St Mary's Primary"), ev("School pick-up", 0, 15, 15, 15, 45, "St Mary's Primary"), ev("School drop-off", 1, 8, 15, 8, 45, "St Mary's Primary")];
  if (id === "calendar.work") return [ev("Stand-up and planning", 0, 9, 30, 10, 15, "Teams"), ev("Lunch with Tom", 1, 12, 30, 13, 30, "Côte, Milsom Street")];
  return [];
}

/** A climate service call lands on the fake thermostat a moment later, as it would in Home Assistant. */
function applyClimate(hass: HomeAssistant, s: string, { entity_id, ...data }: Record<string, unknown>) {
  const old = hass.states[entity_id as string];
  if (!old) return;
  const ent = s === "set_hvac_mode" ? { ...old, state: data.hvac_mode as string } : { ...old, attributes: { ...old.attributes, ...data } };
  const next = { ...hass, states: { ...hass.states, [entity_id as string]: ent } };
  for (const el of document.querySelectorAll("halo-thermostat-card, nsp-thermostat-card")) if ((el as any)._hass === hass) (el as any).hass = next;
}

/** homeassistant.toggle flips an on/off entity, so the Entity card's tap can be tried. */
function applyToggle(hass: HomeAssistant, { entity_id }: Record<string, unknown>) {
  const old = hass.states[entity_id as string];
  if (!old || (old.state !== "on" && old.state !== "off")) return;
  const next = { ...hass, states: { ...hass.states, [entity_id as string]: { ...old, state: old.state === "on" ? "off" : "on" } } };
  for (const el of document.querySelectorAll("halo-entity-card")) if ((el as any)._hass === hass) (el as any).hass = next;
}

function makeHass(dark: boolean, over = {}): HomeAssistant {
  const st = states(over) as Record<string, any>;
  return {
    states: st, themes: { darkMode: dark }, config: { unit_system: { temperature: "°C" } },
    entities: { "media_player.lounge": { device_id: "d1" }, "media_player.study": { device_id: "d2" }, ...Object.fromEntries(["camera.drive", "binary_sensor.drive_person_detected", "binary_sensor.drive_vehicle_detected", "binary_sensor.drive_animal_detected", "binary_sensor.drive_package_detected", "event.drive_vehicle"].map((x) => [x, { device_id: "cam" }])) },
    devices: { d1: { model: "Era 300" }, d2: { model: "Sonos One" } },
    connection: {
      async subscribeMessage(cb: (m: unknown) => void, msg: { entity_ids: string[]; start_time: string; type?: string; forecast_type?: string }) {
        if (msg.type === "weather/subscribe_forecast") { setTimeout(() => cb({ type: msg.forecast_type, forecast: forecast(msg.forecast_type!, (msg as any).entity_id === "weather.night") }), 30); return () => {}; }
        const t0 = Date.parse(msg.start_time), t1 = Date.now(); const out: Record<string, { s: string; lu: number }[]> = {};
        for (const id of msg.entity_ids) out[id] = Array.from({ length: 120 }, (_, i) => ({ s: String(id === "sensor.pv_total" ? Math.round(solarAct(new Date(t0 + (i / 119) * (t1 - t0)).getHours() + new Date(t0 + (i / 119) * (t1 - t0)).getMinutes() / 60) * 1000) : (shape[id]?.(i / 119)) ?? 0), lu: (t0 + (i / 119) * (t1 - t0)) / 1000 }));
        setTimeout(() => cb({ states: out }), 50); return () => {};
      },
    },
    async callService(this: HomeAssistant, d: string, s: string, data: Record<string, unknown>) {
      console.log("service", d, s, data);
      if (d === "climate") setTimeout(() => applyClimate(this, s, data), 400);
      if (d === "homeassistant" && s === "toggle") applyToggle(this, data);
    },
    async callApi(_m: string, path: string) { return calendarEvents(path.split("?")[0].replace("calendars/", "")); },
    async callWS(m: { type?: string; statistic_ids?: string[]; start_time?: string }) {
      if (m?.type === "energy/solar_forecast") return solarForecast();
      if (m?.type === "history/history_during_period") {
        const ago = (min: number) => (Date.now() - min * 60_000) / 1000;
        const row = (p: string, min: number, id: string, color: string, vehicleType: string) => ({ s: new Date(ago(min) * 1000).toISOString(), a: { license_plate: p, event_id: id, attributes: { color: { val: color, confidence: 90 }, vehicleType: { val: vehicleType, confidence: 88 } } }, lu: ago(min) });
        const on = (min: number) => [{ s: "on", a: {}, lu: ago(min) }, { s: "off", a: {}, lu: ago(min - 1) }];
        return { "binary_sensor.drive_vehicle_detected": on(12), "binary_sensor.drive_animal_detected": on(200), "event.driveway_vehicle": [row("AB12CDE", 1500, "p1", "white", "hatchback"), row("LP68TRV", 600, "p6", "black", "pickupTruck"), row("GH56JKL", 260, "p2", "white", "van"), row("CD34EFG", 95, "p3", "silver", "sedan"), row("YK19WXZ", 38, "p4", "red", "suv"), row("AB12CDE", 2, "p5", "white", "hatchback")] };
      }
      if (m?.type === "recorder/statistics_during_period") {
        const t0 = Date.parse(m.start_time!), n = Math.floor((Date.now() - t0) / 3600e3);
        return Object.fromEntries((m.statistic_ids ?? []).map((id) => [id, Array.from({ length: n }, (_, i) => ({ start: t0 + i * 3600e3, mean: shape[id]?.(((i % 24) / 24)) ?? 0 }))]));
      }
      return { children: [] };
    },
  } as unknown as HomeAssistant;
}

const energy = { type: "custom:halo-energy-card", solar_power: "sensor.solar_power", solar_energy: "sensor.solar_today", solar_forecast: "sensor.solar_forecast", battery_soc: "sensor.soc", battery_power: "sensor.battery_power", grid_power: "sensor.grid_power", grid_cost: "sensor.grid_cost", home_power: "sensor.home_power", reserve_entity: "number.reserve", mode_entity: "select.mode" };
const media = { type: "custom:halo-media-card", entity: "media_player.lounge", players: ["media_player.lounge", "media_player.kitchen", "media_player.bedroom", "media_player.study"] };
const m140i = { type: "custom:halo-vehicle-card", name: "M140i", fuel_type: "ice", image_preset: "m140i", colour: "#b3262f", level: "sensor.fuel", tank_size: 52, range: "sensor.petrol_range", odometer: "sensor.petrol_odo", lock: "lock.m140i", location: "device_tracker.m140i" };
const van = { type: "custom:halo-vehicle-card", name: "e-Vivaro", fuel_type: "ev", image_preset: "e-vivaro", colour: "#2fbf4a", level: "sensor.van_soc", range: "sensor.van_range", odometer: "sensor.van_odo", charging: "binary_sensor.van_charging", location: "device_tracker.van" };

const lights = { type: "custom:halo-light-card", name: "Living room", lights: [
  { entity: "light.pendant", type: "pendant" }, { entity: "light.downlight", type: "downlight" }, { entity: "light.shelf", name: "Shelf", type: "strip" },
  { entity: "light.tower", name: "Corner", type: "pole" }, { entity: "light.hall", type: "downlight" }, { entity: "light.lamp" } ] };

const scenes = { type: "custom:halo-scenes-card", scenes: [{ entity: "scene.movie", colour: "#7a5cf0" }, { entity: "scene.relax", colour: "#e8803d" }, { entity: "scene.bright", colour: "#e8b923" }, { entity: "scene.night", colour: "#3d6ee8" }] };

// Custom icons: pasted markup (a sun with a black outline and white face, to show the ink/surface swap) and a bare MDI path.
const SUN = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none"><circle cx="32" cy="32" r="11" fill="#F9C74F" stroke="#000" stroke-width="3"/><circle cx="32" cy="32" r="5" fill="#fff"/><g stroke="#F9C74F" stroke-width="4" stroke-linecap="round"><path d="M32 7V14M32 50V57M7 32H14M50 32H57"/><path d="M14.3 14.3L19 19M45 45L49.7 49.7M49.7 14.3L45 19M19 45L14.3 49.7"/></g></svg>`;
const tile = (cfg: object) => ({ type: "custom:halo-entity-card", ...cfg });
const grid = (c: any) => { c.layout = "grid"; };
// Sections widths at a 378px column: small (3 columns) is 88px wide, large (6 columns) 185px. At 480 (NSPanel): 114 and 236.
const tSmall = [
  tile({ entity: "sensor.home_power", name: "House", icon_colour: "purple" }),
  tile({ entity: "sensor.solar_power", name: "Solar", icon_svg: SUN, secondary_entity: "sensor.solar_today", secondary_name: "Today" }),
  tile({ entity: "climate.hallway", attribute: "current_temperature", name: "Hallway", decimals: 1, icon_colour: "orange", secondary_text: "Heating" }),
  tile({ entity: "sensor.grid_cost", name: "Today", theme: "dusk", secondary_text: "on electricity" }),
];
const tLarge = tile({ entity: "sensor.home_power", name: "House", size: "large", icon_colour: "purple", graph: true, graph_colour: "purple", secondary_entity: "sensor.grid_power", secondary_name: "Grid" });
// Gauges: battery ring, solar semicircle (0 to 1500 W), house line (0 to 3000 W), CO₂-style bands on house power.
const gRing = tile({ entity: "sensor.soc", name: "Battery", size: "large", icon: "mdi:battery", icon_colour: "green", display: "gauge", secondary_text: "Charging" });
const gSemi = tile({ entity: "sensor.solar_power", name: "Solar", size: "large", icon_svg: SUN, icon_colour: "yellow", display: "gauge", gauge_style: "semicircle", gauge_max: 1500, secondary_entity: "sensor.solar_today", secondary_name: "Today" });
const gLine = tile({ entity: "sensor.home_power", name: "House", size: "large", icon_colour: "purple", display: "gauge", gauge_style: "line", gauge_max: 3000, secondary_entity: "sensor.grid_power", secondary_name: "Grid" });
const gBands = { gauge_min: 0, gauge_max: 3000, gauge_bands: true, colour_rules: [{ above: 2000, colour: "red" }, { above: 1500, colour: "orange" }], icon_colour: "green" };
const tRule = tile({ entity: "sensor.home_power", name: "House", size: "large", graph: true, colour_rules: [{ above: 1500, colour: "red" }, { above: 1000, colour: "orange" }], secondary_text: "Red above 1.5 kW" });

const today = { type: "custom:halo-today-card", name: "Sam", greeting: "cheeky",
  calendars: [{ entity: "calendar.family", colour: "#e0568a" }, { entity: "calendar.work", colour: "#2f7bff" }, { entity: "calendar.school", colour: "#1f9d63" }],
  weather: "weather.home", bins: [{ name: "Recycling", colour: "blue", entity: "sensor.recycling_next" }, { name: "Waste", colour: "black", entity: "sensor.waste_next" }],
  vehicles: [{ name: "M140i", kind: "ice", image_preset: "m140i", level: "sensor.fuel", tank_size: 52, range: "sensor.petrol_range" }, { name: "e-Vivaro", kind: "ev", image_preset: "e-vivaro", level: "sensor.van_soc", range: "sensor.van_range", charging: "binary_sensor.van_charging" }],
  rates_today: "event.agile_today", rates_tomorrow: "event.agile_tomorrow", media: ["media_player.lounge", "media_player.study"] };
const vanLow = { "sensor.van_soc": e("sensor.van_soc", "22", { unit_of_measurement: "%" })[1], "binary_sensor.van_charging": e("binary_sensor.van_charging", "off")[1] };
const quiet = { "media_player.lounge": e("media_player.lounge", "paused", { friendly_name: "Living room" })[1] };

const th = (entity: string, extra = {}) => ({ type: "custom:halo-thermostat-card", entity, ...extra });

const graph = <T extends object>(cfg: T) => ({ type: "custom:halo-graph-card", ...cfg });
const SOLAR = graph({ ...solarPreset(), series: [{ name: "Forecast", source: "energy_forecast", style: "area", colour: "yellow" }, { name: "Actual", entity: "sensor.pv_total", style: "line" }],
  figures: [{ label: "Generated", series: "Actual", calc: "total", window: "today", compare: "Forecast" }, ...solarPreset().figures!] });
const AGILE = graph({ ...agilePreset(), series: [{ ...agilePreset().series[0], entities: ["event.agile_today", "event.agile_tomorrow"] }] });
const MIXED = graph({ name: "Rates and sun", series: [{ ...AGILE.series[0] }, { name: "Forecast", source: "energy_forecast", style: "area", colour: "yellow" }],
  figures: [{ label: "Rate now", series: "Rate", calc: "now" }, { label: "Cheapest", series: "Rate", calc: "lowest", window: "next", hours: 24 }, { label: "Sun left", series: "Forecast", calc: "remaining", window: "today" }, { label: "Tomorrow", series: "Forecast", calc: "total", window: "tomorrow" }] });
const HOUSE = graph({ name: "House and grid", period: "last", hours: 12, series: [{ name: "House", entity: "sensor.home_power", colour: "purple" }, { name: "Grid", entity: "sensor.grid_power", style: "area", colour: "blue" }],
  figures: [{ label: "House now", series: "House", calc: "now" }, { label: "Used", series: "House", calc: "total", window: "today" }, { label: "Peak", series: "House", calc: "highest", window: "today" }] });
const USAGE = graph({ name: "Hourly use", period: "last", hours: 24, series: [{ name: "House", entity: "sensor.home_power", style: "bars", slot_minutes: 60, colour: "purple", colour_rules: [{ above: 1.5, colour: "red" }] }], figures: [{ label: "Today", calc: "total", window: "today" }] });
function graphSpecs(): Spec[] {
  return [
    { id: "g-sol", title: "Graph: Solar preset 12x6", tag: "halo-graph-card", cfg: SOLAR, w: 378, h: 376 },
    { id: "g-sol-hov", title: "Graph: Solar, reading at 11:30", tag: "halo-graph-card", cfg: SOLAR, w: 378, h: 376, setup: (c) => { c._hov = Date.parse(at(0, 11, 30)); } },
    { id: "g-sol-tom", title: "Graph: Solar tomorrow", tag: "halo-graph-card", cfg: SOLAR, w: 378, h: 376, setup: (c) => { c._day = "tomorrow"; } },
    { id: "g-sol-night", title: "Graph: Solar night", tag: "halo-graph-card", cfg: SOLAR, w: 378, h: 376, dark: true },
    { id: "g-sol-c", title: "Graph: Solar compact 12x2", tag: "halo-graph-card", cfg: SOLAR, w: 378, h: 120 },
    { id: "g-ag", title: "Graph: Agile preset 12x6", tag: "halo-graph-card", cfg: AGILE, w: 378, h: 376 },
    { id: "g-ag-hov", title: "Graph: Agile, reading", tag: "halo-graph-card", cfg: AGILE, w: 378, h: 376, setup: (c) => { c._hov = Date.parse(at(0, 17, 40)); } },
    { id: "g-ag-night", title: "Graph: Agile night", tag: "halo-graph-card", cfg: AGILE, w: 378, h: 376, dark: true },
    { id: "g-ag-c", title: "Graph: Agile compact 12x2", tag: "halo-graph-card", cfg: AGILE, w: 378, h: 120 },
    { id: "g-ag-nsp", title: "Graph: Agile NSP 480x376", tag: "halo-graph-card", cfg: AGILE, w: 480, h: 376 },
    { id: "g-mixed", title: "Graph: rates and sun, two axes", tag: "halo-graph-card", cfg: MIXED, w: 378, h: 376, setup: (c) => { c._hov = Date.parse(at(0, 12, 10)); } },
    { id: "g-house", title: "Graph: last 12 h, two lines", tag: "halo-graph-card", cfg: HOUSE, w: 378, h: 376 },
    { id: "g-usage", title: "Graph: history as hourly bars", tag: "halo-graph-card", cfg: USAGE, w: 378, h: 376 },
    { id: "g-week", title: "Graph: last week (statistics)", tag: "halo-graph-card", cfg: { ...HOUSE, name: "House, week", hours: 168, series: [HOUSE.series[0]] }, w: 378, h: 376 },
    { id: "g-empty", title: "Graph: no series", tag: "halo-graph-card", cfg: graph({ series: [] }), w: 378, h: 376 },
  ];
}

type Spec = { setup?: (c: any) => void; id: string; title: string; tag: string; cfg: object; w: number; h: number; dark?: boolean; over?: Record<string, unknown> };
const specs: Spec[] = [
  { id: "today", title: "Today, column", tag: "halo-today-card", cfg: today, w: 378, h: 0, over: vanLow },
  { id: "today-quiet", title: "Today, nothing playing, van charging", tag: "halo-today-card", cfg: today, w: 378, h: 0, over: quiet },
  { id: "today-night", title: "Today night", tag: "halo-today-card", cfg: today, w: 378, h: 0, dark: true, over: vanLow },
  { id: "today-wide", title: "Today wall panel", tag: "halo-today-card", cfg: today, w: 860, h: 0, over: vanLow },
  { id: "today-date", title: "Today, big date, rude", tag: "halo-today-card", cfg: { ...today, header: "date", greeting: "rude" }, w: 378, h: 0, over: quiet },
  { id: "title-greet", title: "Title greeting", tag: "halo-title-card", cfg: { type: "custom:halo-title-card", name: "Sam", weather: "weather.home" }, w: 378, h: 0 },
  { id: "title-date", title: "Title big date", tag: "halo-title-card", cfg: { type: "custom:halo-title-card", style: "date", name: "Sam", weather: "weather.rain" }, w: 378, h: 0, dark: true },
  { id: "title-head", title: "Title heading", tag: "halo-title-card", cfg: { type: "custom:halo-title-card", style: "heading", title: "Downstairs", subtitle: "3 lights on · heating to 21°", chips: ["lock.m140i", { entity: "sensor.soc", name: "Battery" }] }, w: 378, h: 0 },
  { id: "energy", title: "Energy 12x12", tag: "halo-energy-card", cfg: energy, w: 378, h: 760 },
  { id: "e8", title: "Energy 12x8", tag: "halo-energy-card", cfg: energy, w: 378, h: 464 },
  { id: "e7", title: "Energy 12x7", tag: "halo-energy-card", cfg: energy, w: 378, h: 408 },
  { id: "e6", title: "Energy 12x6", tag: "halo-energy-card", cfg: energy, w: 378, h: 352 },
  { id: "m6", title: "Media 12x6", tag: "halo-media-card", cfg: media, w: 378, h: 352 },
  { id: "m7", title: "Media 12x7", tag: "halo-media-card", cfg: media, w: 378, h: 408 },
  { id: "m9", title: "Media 12x9", tag: "halo-media-card", cfg: media, w: 378, h: 520 },
  { id: "media", title: "Media full", tag: "halo-media-card", cfg: media, w: 378, h: 760 },
  { id: "media-night", title: "Media full night", tag: "halo-media-card", cfg: media, w: 378, h: 760, dark: true },
  { id: "media-compact", title: "Media 12x4", tag: "halo-media-card", cfg: media, w: 378, h: 248 },
  { id: "media-mini", title: "Media 12x2 idle", tag: "halo-media-card", cfg: { ...media, entity: "media_player.study" }, w: 378, h: 120 },
  { id: "media-mini-play", title: "Media 12x2 playing", tag: "halo-media-card", cfg: media, w: 378, h: 120 },
  { id: "media-mini-play480", title: "Media 12x2 playing 480", tag: "halo-media-card", cfg: media, w: 480, h: 120 },
  { id: "media-c3", title: "Media 12x3", tag: "halo-media-card", cfg: media, w: 378, h: 176 },
  { id: "mf7", title: "Media 12x7 favourites", tag: "halo-media-card", cfg: media, w: 378, h: 408, setup: (c) => { c._favs = true; } },
  { id: "mf9", title: "Media 12x9 favourites", tag: "halo-media-card", cfg: media, w: 378, h: 520, setup: (c) => { c._favs = true; } },
  { id: "mffull", title: "Media full favourites", tag: "halo-media-card", cfg: media, w: 378, h: 760, setup: (c) => { c._favs = true; } },
  { id: "mf-nsp", title: "Media NSP 480x376 favourites", tag: "halo-media-card", cfg: media, w: 480, h: 376, setup: (c) => { c._favs = true; } },
  { id: "mf-night", title: "Media 12x9 favourites night", tag: "halo-media-card", cfg: media, w: 378, h: 520, dark: true, setup: (c) => { c._favs = true; } },
  { id: "media-idle", title: "Media idle full", tag: "halo-media-card", cfg: { ...media, entity: "media_player.study", players: [] }, w: 378, h: 520 },
  { id: "size", title: "Size test 12x6", tag: "halo-size-card", cfg: { type: "custom:halo-size-card" }, w: 378, h: 352 },
  { id: "nsp-m", title: "Media NSP 480x386", tag: "halo-media-card", cfg: media, w: 480, h: 386 },
  { id: "nsp-mfull", title: "Media NSP tall 480x560", tag: "halo-media-card", cfg: media, w: 480, h: 560 },
  { id: "nsp-m376", title: "Media NSP 480x376", tag: "halo-media-card", cfg: media, w: 480, h: 376 },
  { id: "scenes", title: "Scenes 12x2", tag: "halo-scenes-card", cfg: scenes, w: 378, h: 120 },
  { id: "scenes-nsp", title: "Scenes 12x2 NSP", tag: "halo-scenes-card", cfg: scenes, w: 480, h: 120 },
  { id: "scenes-plain", title: "Scenes no colours", tag: "halo-scenes-card", cfg: { ...scenes, scenes: ["scene.movie", "scene.relax", "scene.bright", "scene.night"] }, w: 378, h: 120 },
  { id: "scenes-night", title: "Scenes night", tag: "halo-scenes-card", cfg: scenes, w: 378, h: 120, dark: true },
  { id: "scenes-titled", title: "Scenes titled 12x3", tag: "halo-scenes-card", cfg: { ...scenes, name: "Scenes" }, w: 378, h: 176 },
  ...tSmall.map((cfg, i) => ({ id: `ent-s${i}`, title: "Entity small 3x2", tag: "halo-entity-card", cfg, w: 88, h: 120, setup: grid })),
  ...tSmall.map((cfg, i) => ({ id: `ent-sn${i}`, title: "Entity small night", tag: "halo-entity-card", cfg, w: 88, h: 120, dark: true, setup: grid })),
  ...[["switch.kettle", "plain"], ["binary_sensor.front_door", "light"], ["light.lamp", "ocean"], ["binary_sensor.hall_motion", "plain"], ["light.garage", "plain"]].flatMap(([entity, theme], i) => [
    { id: `ent-on${i}`, title: "Entity on/off small", tag: "halo-entity-card", cfg: tile({ entity, theme }), w: 88, h: 120, setup: grid },
    { id: `ent-on-n${i}`, title: "Entity on/off small night", tag: "halo-entity-card", cfg: tile({ entity, theme }), w: 88, h: 120, dark: true, setup: grid },
  ]),
  { id: "ent-on-l", title: "Entity on/off large, white on black", tag: "halo-entity-card", cfg: tile({ entity: "light.lamp", name: "Living room lamp", theme: "dark", size: "large", secondary_text: "Tap to switch" }), w: 185, h: 184, setup: grid },
  { id: "ent-on-pink", title: "Entity on/off, pink on colour", tag: "halo-entity-card", cfg: tile({ entity: "switch.kettle", on_colour: "pink" }), w: 88, h: 120, setup: grid },
  { id: "ent-l", title: "Entity large 6x3", tag: "halo-entity-card", cfg: tLarge, w: 185, h: 184, setup: grid },
  { id: "ent-l-night", title: "Entity large night", tag: "halo-entity-card", cfg: tLarge, w: 185, h: 184, dark: true, setup: grid },
  { id: "ent-l-soc", title: "Entity large, % (0 to 100), black on white", tag: "halo-entity-card", cfg: tile({ entity: "sensor.soc", name: "Battery", theme: "light", size: "large", graph: true, graph_colour: "green", icon_colour: "green", secondary_text: "Discharging" }), w: 185, h: 184, setup: grid },
  { id: "ent-l-dark", title: "Entity large, white on black", tag: "halo-entity-card", cfg: tile({ entity: "sensor.grid_power", name: "Grid", theme: "dark", size: "large", graph: true, graph_colour: "blue", graph_scale: "range" }), w: 185, h: 184, setup: grid },
  { id: "ent-l-grad", title: "Entity large, Solar gradient", tag: "halo-entity-card", cfg: tile({ entity: "sensor.solar_power", name: "Solar", theme: "solar", icon_svg: SUN, size: "large", graph: true, secondary_entity: "sensor.solar_today", secondary_name: "Today" }), w: 185, h: 184, setup: grid },
  { id: "ent-l-grad-night", title: "Entity large, Ocean night", tag: "halo-entity-card", cfg: tile({ entity: "sensor.home_power", name: "House", theme: "ocean", size: "large", graph: true }), w: 185, h: 184, dark: true, setup: grid },
  { id: "ent-l-rule", title: "Entity large, colour rule (red above 1.5 kW)", tag: "halo-entity-card", cfg: tRule, w: 185, h: 184, setup: grid },
  { id: "ent-l-week", title: "Entity large, one week (statistics)", tag: "halo-entity-card", cfg: { ...tLarge, graph_hours: 168 }, w: 185, h: 184, setup: grid },
  { id: "ent-l-nog", title: "Entity large, no graph", tag: "halo-entity-card", cfg: { ...tLarge, graph: false }, w: 185, h: 184, setup: grid },
  { id: "ent-l-nsp", title: "Entity large NSP 236x184", tag: "halo-entity-card", cfg: tLarge, w: 236, h: 184, setup: grid },
  { id: "ent-s-nsp", title: "Entity small NSP 114x120", tag: "halo-entity-card", cfg: tSmall[0], w: 114, h: 120, setup: grid },
  // Small tiles stretched to 6 x 2 in the layout editor: wide but short, so the line below must still fit.
  { id: "ent-w6", title: "Entity small stretched to 6x2, line below", tag: "halo-entity-card", cfg: tile({ entity: "sensor.solar_power", name: "Solar", secondary_entity: "sensor.solar_today", secondary_name: "Today" }), w: 185, h: 120, setup: grid },
  { id: "ent-w6-text", title: "Entity small stretched to 6x2, your text", tag: "halo-entity-card", cfg: tile({ entity: "climate.hallway", attribute: "current_temperature", name: "Hallway", decimals: 1, icon_colour: "orange", secondary_text: "Heating to 22°" }), w: 185, h: 120, setup: grid },
  { id: "ent-w6-graph", title: "Entity small stretched to 6x2, graph on", tag: "halo-entity-card", cfg: tile({ entity: "sensor.home_power", name: "House", graph: true, secondary_entity: "sensor.grid_power", secondary_name: "Grid" }), w: 185, h: 120, setup: grid },
  { id: "ent-w12", title: "Entity small stretched to 12x2", tag: "halo-entity-card", cfg: tile({ entity: "sensor.solar_power", name: "Solar", secondary_entity: "sensor.solar_today", secondary_name: "Today" }), w: 378, h: 120, setup: grid },
  { id: "ent-g-ring", title: "Gauge ring 6x3", tag: "halo-entity-card", cfg: gRing, w: 185, h: 184, setup: grid },
  { id: "ent-g-semi", title: "Gauge semicircle 6x3", tag: "halo-entity-card", cfg: gSemi, w: 185, h: 184, setup: grid },
  { id: "ent-g-line", title: "Gauge line 6x3", tag: "halo-entity-card", cfg: gLine, w: 185, h: 184, setup: grid },
  { id: "ent-g-ring-n", title: "Gauge ring night 236x184", tag: "halo-entity-card", cfg: gRing, w: 236, h: 184, dark: true, setup: grid },
  { id: "ent-g-semi-n", title: "Gauge semicircle night 236x184", tag: "halo-entity-card", cfg: gSemi, w: 236, h: 184, dark: true, setup: grid },
  { id: "ent-g-line-n", title: "Gauge line night 236x184", tag: "halo-entity-card", cfg: gLine, w: 236, h: 184, dark: true, setup: grid },
  { id: "ent-g-ring-s", title: "Gauge ring 3x2", tag: "halo-entity-card", cfg: { ...gRing, size: "small" }, w: 88, h: 120, setup: grid },
  { id: "ent-g-semi-s", title: "Gauge semicircle 3x2", tag: "halo-entity-card", cfg: { ...gSemi, size: "small" }, w: 88, h: 120, setup: grid },
  { id: "ent-g-line-s", title: "Gauge line 3x2", tag: "halo-entity-card", cfg: { ...gLine, size: "small" }, w: 88, h: 120, setup: grid },
  { id: "ent-g-ring-w", title: "Gauge ring resized 6x2", tag: "halo-entity-card", cfg: gRing, w: 185, h: 120, setup: grid },
  { id: "ent-g-semi-w", title: "Gauge semicircle resized 6x2", tag: "halo-entity-card", cfg: gSemi, w: 185, h: 120, setup: grid },
  { id: "ent-g-line-w", title: "Gauge line resized 6x2", tag: "halo-entity-card", cfg: gLine, w: 185, h: 120, setup: grid },
  { id: "ent-g-grad", title: "Gauge ring, Aurora", tag: "halo-entity-card", cfg: { ...gRing, theme: "aurora" }, w: 185, h: 184, setup: grid },
  { id: "ent-g-grad-semi", title: "Gauge semicircle, Solar gradient", tag: "halo-entity-card", cfg: { ...gSemi, theme: "solar" }, w: 185, h: 184, setup: grid },
  { id: "ent-g-light", title: "Gauge line, black on white", tag: "halo-entity-card", cfg: { ...gLine, theme: "light" }, w: 185, h: 184, setup: grid },
  { id: "ent-g-dark", title: "Gauge semicircle, white on black", tag: "halo-entity-card", cfg: { ...gSemi, theme: "dark" }, w: 185, h: 184, setup: grid },
  { id: "ent-g-bands", title: "Gauge semicircle, colour bands", tag: "halo-entity-card", cfg: { ...gSemi, entity: "sensor.home_power", name: "House", ...gBands }, w: 185, h: 184, setup: grid },
  { id: "ent-g-bands-l", title: "Gauge line, colour bands", tag: "halo-entity-card", cfg: { ...gLine, ...gBands }, w: 185, h: 184, setup: grid },
  { id: "ent-g-attr", title: "Gauge on an attribute (humidity)", tag: "halo-entity-card", cfg: tile({ entity: "climate.hallway", attribute: "current_humidity", name: "Humidity", icon: "mdi:water-percent", icon_colour: "blue", display: "gauge", gauge_style: "semicircle" }), w: 88, h: 120, setup: grid },
  { id: "ent-g-masonry", title: "Gauge ring, masonry", tag: "halo-entity-card", cfg: gRing, w: 378, h: 0 },
  { id: "ent-masonry", title: "Entity large, masonry (no height given)", tag: "halo-entity-card", cfg: tLarge, w: 378, h: 0 },
  { id: "th-heat", title: "Thermostat heating 12x7", tag: "halo-thermostat-card", cfg: th("climate.hallway"), w: 378, h: 440 },
  { id: "th-376", title: "Thermostat 12x6", tag: "halo-thermostat-card", cfg: th("climate.hallway"), w: 378, h: 376 },
  { id: "th-cool", title: "Cooling", tag: "halo-thermostat-card", cfg: th("climate.cooling"), w: 378, h: 440 },
  { id: "th-idle", title: "Idle", tag: "halo-thermostat-card", cfg: th("climate.idle"), w: 378, h: 440 },
  { id: "th-off", title: "Off", tag: "halo-thermostat-card", cfg: th("climate.off"), w: 378, h: 440 },
  { id: "th-range", title: "Heat/Cool range", tag: "halo-thermostat-card", cfg: th("climate.range"), w: 378, h: 440 },
  { id: "th-night", title: "Night heating", tag: "halo-thermostat-card", cfg: th("climate.hallway"), w: 378, h: 440, dark: true },
  { id: "th-heat-modes", title: "Only Heat and Off ticked", tag: "halo-thermostat-card", cfg: th("climate.hallway", { hvac_modes: ["heat", "off"] }), w: 378, h: 440 },
  { id: "th-nsp", title: "Dial at 480x376", tag: "halo-thermostat-card", cfg: th("climate.hallway"), w: 480, h: 376 },
  { id: "th-c-off", title: "Compact off", tag: "halo-thermostat-card", cfg: th("climate.off"), w: 378, h: 120 },
  { id: "th-c", title: "Compact 12x2", tag: "halo-thermostat-card", cfg: th("climate.hallway"), w: 378, h: 120 },
  { id: "th-c-idle", title: "Compact idle at target", tag: "halo-thermostat-card", cfg: th("climate.idle"), w: 378, h: 120 },
  { id: "th-c480", title: "Compact 480", tag: "halo-thermostat-card", cfg: th("climate.hallway"), w: 480, h: 120 },
  { id: "th-c-cool", title: "Compact cooling", tag: "halo-thermostat-card", cfg: th("climate.cooling"), w: 378, h: 120 },
  { id: "th-c-night", title: "Compact night", tag: "halo-thermostat-card", cfg: th("climate.hallway"), w: 378, h: 120, dark: true },
  { id: "wx", title: "Weather today 12x7", tag: "halo-weather-card", cfg: { type: "custom:halo-weather-card", entity: "weather.home" }, w: 378, h: 440 },
  { id: "wx-wk", title: "Current + weekly 12x9", tag: "halo-weather-card", cfg: { type: "custom:halo-weather-card", entity: "weather.home", sections: ["current", "weekly"] }, w: 378, h: 568 },
  { id: "wx-all", title: "All three 12x11", tag: "halo-weather-card", cfg: { type: "custom:halo-weather-card", entity: "weather.home", sections: ["current", "hourly", "weekly"] }, w: 378, h: 696 },
  { id: "wx-all-night", title: "All three night", tag: "halo-weather-card", cfg: { type: "custom:halo-weather-card", entity: "weather.night", sections: ["current", "hourly", "weekly"] }, w: 378, h: 696, dark: true, over: { "sun.sun": e("sun.sun", "below_horizon")[1] } },
  { id: "wx-hw", title: "Hourly + weekly 12x8", tag: "halo-weather-card", cfg: { type: "custom:halo-weather-card", entity: "weather.home", sections: ["hourly", "weekly"] }, w: 378, h: 504 },
  { id: "wx-h", title: "Hourly only 12x3", tag: "halo-weather-card", cfg: { type: "custom:halo-weather-card", entity: "weather.home", sections: ["hourly"] }, w: 378, h: 184 },
  { id: "wx-w", title: "Weekly only 12x6", tag: "halo-weather-card", cfg: { type: "custom:halo-weather-card", entity: "weather.home", sections: ["weekly"] }, w: 378, h: 376 },
  { id: "wx-cur", title: "Current only 12x5", tag: "halo-weather-card", cfg: { type: "custom:halo-weather-card", entity: "weather.home", sections: ["current"] }, w: 378, h: 312 },
  { id: "wx-night", title: "Weather night", tag: "halo-weather-card", cfg: { type: "custom:halo-weather-card", entity: "weather.night" }, w: 378, h: 440, dark: true, over: { "sun.sun": e("sun.sun", "below_horizon")[1] } },
  { id: "wx-rain", title: "Weather rain", tag: "halo-weather-card", cfg: { type: "custom:halo-weather-card", entity: "weather.rain" }, w: 378, h: 440 },
  { id: "wx-c", title: "Weather compact 12x2", tag: "halo-weather-card", cfg: { type: "custom:halo-weather-card", entity: "weather.home" }, w: 378, h: 120 },
  { id: "wx-c480", title: "Weather compact 480", tag: "halo-weather-card", cfg: { type: "custom:halo-weather-card", entity: "weather.home" }, w: 480, h: 120 },
  { id: "wx-c-night", title: "Weather compact night", tag: "halo-weather-card", cfg: { type: "custom:halo-weather-card", entity: "weather.night" }, w: 378, h: 120, dark: true, over: { "sun.sun": e("sun.sun", "below_horizon")[1] } },
  { id: "wx-c-rain", title: "Weather compact rain", tag: "halo-weather-card", cfg: { type: "custom:halo-weather-card", entity: "weather.rain" }, w: 378, h: 120 },
  { id: "wx-nsp", title: "Weather today NSP 480x376", tag: "halo-weather-card", cfg: { type: "custom:halo-weather-card", entity: "weather.home" }, w: 480, h: 376 },
  { id: "wx-nsp-wk", title: "Current + weekly NSP 480x376 (trimmed)", tag: "halo-weather-card", cfg: { type: "custom:halo-weather-card", entity: "weather.home", sections: ["current", "weekly"] }, w: 480, h: 376 },
  { id: "wx-nofc", title: "No forecast", tag: "halo-weather-card", cfg: { type: "custom:halo-weather-card", entity: "weather.nofc" }, w: 378, h: 440 },
  ...graphSpecs(),
  { id: "light", title: "Lights day", tag: "halo-light-card", cfg: lights, w: 378, h: 330 },
  { id: "light-3", title: "Lights 3", tag: "halo-light-card", cfg: { ...lights, name: "Kitchen", lights: lights.lights.slice(0, 3) }, w: 378, h: 200 },
  { id: "light-off", title: "Lights off", tag: "halo-light-card", cfg: lights, w: 378, h: 330, over: Object.fromEntries(["pendant","downlight","shelf","tower","lamp"].map((n) => [`light.${n}`, e(`light.${n}`, "off", { friendly_name: n, supported_color_modes: ["rgb"] })[1]])) },
  { id: "nsp-l4", title: "Lights NSP 4 lights 480x376", tag: "halo-light-card", cfg: { ...lights, lights: [lights.lights[0], lights.lights[1], lights.lights[2], lights.lights[3]] }, w: 480, h: 376 },
  { id: "nsp-l6", title: "Lights NSP 6 lights 480x376", tag: "halo-light-card", cfg: lights, w: 480, h: 376 },
  { id: "light-night", title: "Lights night", tag: "halo-light-card", cfg: lights, w: 378, h: 330, dark: true },
  { id: "sl-pendant", title: "Light 12x2, pendant", tag: "halo-single-light-card", cfg: { type: "custom:halo-single-light-card", entity: "light.dining", fitting: "pendant" }, w: 378, h: 120 },
  { id: "sl-night", title: "Light night, pendant", tag: "halo-single-light-card", cfg: { type: "custom:halo-single-light-card", entity: "light.dining", fitting: "pendant" }, w: 378, h: 120, dark: true },
  { id: "sl-icon", title: "Light, icon (no picture)", tag: "halo-single-light-card", cfg: { type: "custom:halo-single-light-card", entity: "light.garden" }, w: 378, h: 120 },
  { id: "sl-dim", title: "Light dimmer, downlight", tag: "halo-single-light-card", cfg: { type: "custom:halo-single-light-card", entity: "light.hallway", fitting: "downlight" }, w: 378, h: 120 },
  { id: "sl-off", title: "Light off, lantern", tag: "halo-single-light-card", cfg: { type: "custom:halo-single-light-card", entity: "light.front", fitting: "lantern" }, w: 378, h: 120 },
  { id: "sl-bar", title: "Light, bar", tag: "halo-single-light-card", cfg: { type: "custom:halo-single-light-card", entity: "light.garden", fitting: "bar" }, w: 378, h: 120 },
  { id: "sl-bloom", title: "Light, bloom", tag: "halo-single-light-card", cfg: { type: "custom:halo-single-light-card", entity: "light.dining", fitting: "bloom" }, w: 378, h: 120 },
  { id: "sl-gem", title: "Light, gem", tag: "halo-single-light-card", cfg: { type: "custom:halo-single-light-card", entity: "light.dining", fitting: "gem" }, w: 378, h: 120, dark: true },
  { id: "sl-chandelier", title: "Light, chandelier", tag: "halo-single-light-card", cfg: { type: "custom:halo-single-light-card", entity: "light.garden", fitting: "chandelier" }, w: 378, h: 120 },
  { id: "sl-fairy", title: "Light, fairy", tag: "halo-single-light-card", cfg: { type: "custom:halo-single-light-card", entity: "light.dining", fitting: "fairy" }, w: 378, h: 120, dark: true },
  { id: "sl-string", title: "Light, string", tag: "halo-single-light-card", cfg: { type: "custom:halo-single-light-card", entity: "light.front", fitting: "string" }, w: 378, h: 120 },
  { id: "sl-c-narrow", title: "Light 9x2, icon", tag: "halo-single-light-card", cfg: { type: "custom:halo-single-light-card", entity: "light.garden" }, w: 280, h: 120 },
  { id: "sl-mini", title: "Light mini 6x2, icon", tag: "halo-single-light-card", cfg: { type: "custom:halo-single-light-card", entity: "light.dining", icon: "mdi:sofa" }, w: 185, h: 120 },
  { id: "sl-mini-fx", title: "Light mini, lantern off", tag: "halo-single-light-card", cfg: { type: "custom:halo-single-light-card", entity: "light.front", fitting: "lantern" }, w: 185, h: 120 },
  { id: "sl-mini-night", title: "Light mini night, path", tag: "halo-single-light-card", cfg: { type: "custom:halo-single-light-card", entity: "light.garden", fitting: "path" }, w: 185, h: 120, dark: true },
  { id: "bd-tile", title: "Backdrop daylight tile 12x2", tag: "halo-backdrop-card", cfg: { type: "custom:halo-backdrop-card" }, w: 378, h: 120 },
  { id: "bd-tile-night", title: "Backdrop tile night", tag: "halo-backdrop-card", cfg: { type: "custom:halo-backdrop-card" }, w: 378, h: 120, dark: true },
  { id: "bd-tile-6", title: "Backdrop tile 6x2 (no arc)", tag: "halo-backdrop-card", cfg: { type: "custom:halo-backdrop-card" }, w: 185, h: 120 },
  { id: "bd-hidden-edit", title: "Backdrop hidden, while editing", tag: "halo-backdrop-card", cfg: { type: "custom:halo-backdrop-card", show: "hidden" }, w: 378, h: 0, setup: (c) => { c.preview = true; } },
  { id: "veh-m140i", title: "M140i 12x4", tag: "halo-vehicle-card", cfg: m140i, w: 378, h: 248 },
  { id: "veh-van", title: "e-Vivaro 12x4", tag: "halo-vehicle-card", cfg: van, w: 378, h: 248 },
  { id: "veh-m140i-night", title: "M140i 12x4 night", tag: "halo-vehicle-card", cfg: m140i, w: 378, h: 248, dark: true },
  { id: "veh-m140i-3", title: "M140i 12x3", tag: "halo-vehicle-card", cfg: m140i, w: 378, h: 192 },
  { id: "veh-van-3", title: "e-Vivaro 12x3", tag: "halo-vehicle-card", cfg: van, w: 378, h: 192 },
  { id: "veh-away", title: "M140i away, long street", tag: "halo-vehicle-card", cfg: { ...m140i, address: "sensor.m140i_address" }, w: 378, h: 248,
    over: { "device_tracker.m140i": e("device_tracker.m140i", "not_home", { latitude: 51.56, longitude: -1.79 })[1], "sensor.m140i_address": e("sensor.m140i_address", "14 Great Western Way Industrial Estate Road, Swindon, SN5 7XX")[1] } },
  { id: "veh-away-gps", title: "M140i away, distance", tag: "halo-vehicle-card", cfg: m140i, w: 378, h: 248,
    over: { "device_tracker.m140i": e("device_tracker.m140i", "not_home", { latitude: 51.62, longitude: -1.79 })[1], "zone.home": e("zone.home", "0", { friendly_name: "Home", latitude: 51.56, longitude: -1.78 })[1] } },
  { id: "veh-low", title: "e-Vivaro low, not charging", tag: "halo-vehicle-card", cfg: van, w: 378, h: 248, over: { "sensor.van_soc": e("sensor.van_soc", "14", { unit_of_measurement: "%" })[1], "binary_sensor.van_charging": e("binary_sensor.van_charging", "off")[1] } },
];

// ---- Screenshot scenes ----------------------------------------------------
// ?scene=name renders one card, or a section of tiles on the real 12-column grid (56px rows, 8px gaps), on a transparent page.
type Placed = { tag: string; cfg: object; col?: number; row?: number; c?: number; r: number };
type Scene = { w: number; tiles: Placed[]; dark?: boolean; over?: Record<string, unknown>; page?: boolean };

/** Blue, underwater-looking artwork so the media card blooms blue. */
function blueArt() {
  const c = document.createElement("canvas"); c.width = c.height = 240;
  const g = c.getContext("2d")!;
  const sea = g.createLinearGradient(0, 0, 0, 240); sea.addColorStop(0, "#1d7fc4"); sea.addColorStop(.55, "#0b4f93"); sea.addColorStop(1, "#04234f");
  g.fillStyle = sea; g.fillRect(0, 0, 240, 240);
  const glow = g.createRadialGradient(120, -20, 10, 120, -20, 200); glow.addColorStop(0, "rgba(160,225,255,.75)"); glow.addColorStop(1, "rgba(160,225,255,0)");
  g.fillStyle = glow; g.fillRect(0, 0, 240, 240);
  g.strokeStyle = "rgba(190,235,255,.18)"; g.lineWidth = 2;
  for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(-20, 30 + i * 9); g.bezierCurveTo(60, 20 + i * 11, 160, 45 + i * 8, 260, 25 + i * 10); g.stroke(); }
  return c.toDataURL();
}
const nirvana = () => ({ "media_player.lounge": e("media_player.lounge", "playing", { friendly_name: "Living room", supported_features: FEATS, media_title: "Come As You Are", media_artist: "Nirvana",
  media_album_name: "Nevermind", media_duration: 219, media_position: 74, media_position_updated_at: now, volume_level: 0.42, entity_picture: blueArt(), group_members: ["media_player.lounge", "media_player.kitchen"] })[1] });
const balanced = { "sensor.solar_power": e("sensor.solar_power", "1250", { unit_of_measurement: "W" })[1], "sensor.battery_power": e("sensor.battery_power", "1180", { unit_of_measurement: "W" })[1],
  "sensor.grid_power": e("sensor.grid_power", "4", { unit_of_measurement: "W" })[1], "sensor.home_power": e("sensor.home_power", "2430", { unit_of_measurement: "W", device_class: "power", state_class: "measurement" })[1],
  "sensor.soc": e("sensor.soc", "64", { unit_of_measurement: "%" })[1], "sensor.solar_today": e("sensor.solar_today", "6.8", { unit_of_measurement: "kWh" })[1] };

const one = (tag: string, cfg: object, r: number, extra: Partial<Scene> = {}): Scene => ({ w: 378, tiles: [{ tag, cfg, r }], ...extra });
const T = (cfg: object) => tile(cfg);
const mixTiles: Placed[] = [
  { tag: "halo-entity-card", cfg: T({ entity: "sensor.home_power", name: "House", size: "large", icon_colour: "purple", graph: true, graph_colour: "purple", secondary_entity: "sensor.grid_power", secondary_name: "Grid" }), col: 1, row: 1, c: 6, r: 3 },
  { tag: "halo-entity-card", cfg: T({ entity: "sensor.solar_power", name: "Solar", theme: "solar", icon_svg: SUN, size: "large", graph: true, secondary_entity: "sensor.solar_today", secondary_name: "Today" }), col: 7, row: 1, c: 6, r: 3 },
  { tag: "halo-entity-card", cfg: T({ entity: "climate.hallway", attribute: "current_temperature", name: "Hall", decimals: 1, icon: "mdi:thermometer", icon_colour: "orange", secondary_text: "Heating" }), col: 1, row: 4, c: 3, r: 2 },
  { tag: "halo-entity-card", cfg: T({ entity: "climate.hallway", attribute: "current_humidity", name: "Humidity", icon: "mdi:water-percent", icon_colour: "blue" }), col: 4, row: 4, c: 3, r: 2 },
  { tag: "halo-entity-card", cfg: T({ entity: "sensor.soc", name: "Battery", theme: "light", icon: "mdi:battery", icon_colour: "green", secondary_text: "Charging" }), col: 7, row: 4, c: 3, r: 2 },
  { tag: "halo-entity-card", cfg: T({ entity: "sensor.grid_cost", name: "Today", theme: "dusk", secondary_text: "on power" }), col: 10, row: 4, c: 3, r: 2 },
];
const themeTiles: Placed[] = [
  { tag: "halo-entity-card", cfg: T({ entity: "sensor.soc", name: "Battery", theme: "light", size: "large", icon: "mdi:battery", icon_colour: "green", graph: true, graph_colour: "green", secondary_text: "Discharging" }), col: 1, row: 1, c: 6, r: 3 },
  { tag: "halo-entity-card", cfg: T({ entity: "sensor.grid_power", name: "Grid", theme: "dark", size: "large", icon: "mdi:flash", icon_colour: "blue", graph: true, graph_colour: "blue", secondary_entity: "sensor.grid_cost", secondary_name: "Today" }), col: 7, row: 1, c: 6, r: 3 },
  { tag: "halo-entity-card", cfg: T({ entity: "sensor.home_power", name: "House", theme: "ocean", icon: "mdi:flash" }), col: 1, row: 4, c: 3, r: 2 },
  { tag: "halo-entity-card", cfg: T({ entity: "sensor.solar_power", name: "Solar", theme: "sunset", icon_svg: SUN }), col: 4, row: 4, c: 3, r: 2 },
  { tag: "halo-entity-card", cfg: T({ entity: "climate.hallway", attribute: "current_temperature", name: "Hall", decimals: 1, theme: "aurora", icon: "mdi:thermometer" }), col: 7, row: 4, c: 3, r: 2 },
  { tag: "halo-entity-card", cfg: T({ entity: "sensor.grid_cost", name: "Spent", theme: "graphite", show_icon: false, secondary_text: "today" }), col: 10, row: 4, c: 3, r: 2 },
];
const graphTiles: Placed[] = [
  { tag: "halo-entity-card", cfg: T({ entity: "sensor.home_power", name: "House", size: "large", graph: true, colour_rules: [{ above: 1500, colour: "red" }, { above: 1000, colour: "orange" }], secondary_text: "Red above 1.5 kW" }), col: 1, row: 1, c: 6, r: 3 },
  { tag: "halo-entity-card", cfg: T({ entity: "climate.hallway", attribute: "current_temperature", name: "Hallway", decimals: 1, size: "large", icon: "mdi:thermometer", icon_colour: "orange", secondary_entity: "climate.hallway", secondary_attribute: "current_humidity", secondary_name: "Humidity" }), col: 7, row: 1, c: 6, r: 3 },
  { tag: "halo-entity-card", cfg: T({ entity: "sensor.solar_power", name: "Solar", icon_svg: SUN, icon_colour: "yellow", secondary_entity: "sensor.solar_today", secondary_name: "Today" }), col: 1, row: 4, c: 3, r: 2 },
  { tag: "halo-entity-card", cfg: T({ entity: "sensor.soc", name: "Battery", icon: "mdi:battery", icon_colour: "green" }), col: 4, row: 4, c: 3, r: 2 },
  { tag: "halo-entity-card", cfg: T({ entity: "sensor.grid_power", name: "Grid", theme: "grid", icon: "mdi:flash", secondary_text: "Importing" }), col: 7, row: 4, c: 3, r: 2 },
  { tag: "halo-entity-card", cfg: T({ entity: "sensor.grid_cost", name: "Today", theme: "ember", show_icon: false, secondary_text: "on power" }), col: 10, row: 4, c: 3, r: 2 },
];
const onoffTiles: Placed[] = [
  { tag: "halo-entity-card", cfg: T({ entity: "switch.kettle" }), col: 1, row: 1, c: 3, r: 2 },
  { tag: "halo-entity-card", cfg: T({ entity: "binary_sensor.front_door" }), col: 4, row: 1, c: 3, r: 2 },
  { tag: "halo-entity-card", cfg: T({ entity: "light.lamp", name: "Living room lamp", size: "large", secondary_text: "Tap to switch" }), col: 7, row: 1, c: 6, r: 3 },
  { tag: "halo-entity-card", cfg: T({ entity: "binary_sensor.hall_motion", theme: "ocean" }), col: 1, row: 3, c: 3, r: 2 },
  { tag: "halo-entity-card", cfg: T({ entity: "light.garage" }), col: 4, row: 3, c: 3, r: 2 },
];
const gaugeTiles: Placed[] = [
  { tag: "halo-entity-card", cfg: gRing, col: 1, row: 1, c: 6, r: 3 },
  { tag: "halo-entity-card", cfg: gSemi, col: 7, row: 1, c: 6, r: 3 },
  { tag: "halo-entity-card", cfg: gLine, col: 1, row: 4, c: 6, r: 2 },
  { tag: "halo-entity-card", cfg: T({ entity: "climate.hallway", attribute: "current_humidity", name: "Humidity", icon: "mdi:water-percent", icon_colour: "blue", display: "gauge" }), col: 7, row: 4, c: 3, r: 2 },
  { tag: "halo-entity-card", cfg: T({ entity: "sensor.grid_cost", name: "Spent", theme: "ember", display: "gauge", gauge_style: "line", gauge_max: 5, show_icon: false, secondary_text: "of £5" }), col: 10, row: 4, c: 3, r: 2 },
];
const nsp = (name: string, cfg: object, r: number) => ({ tag: `nsp-${name}-card`, cfg: { type: `custom:nsp-${name}-card`, ...cfg }, r });
// A drawn street in place of a camera, and one detecting a person now.
function camStates() {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720"><rect width="1280" height="720" fill="#8fa3ad"/><rect y="300" width="1280" height="420" fill="#5d6166"/><path d="M400 720L590 300h110l250 420z" fill="#74787d"/><rect x="60" y="120" width="330" height="260" fill="#a4694f"/><rect x="150" y="230" width="80" height="150" fill="#33414f"/><rect x="880" y="380" width="260" height="90" rx="22" fill="#c33a36"/><rect x="930" y="330" width="160" height="70" rx="18" fill="#26303a"/></svg>`;
  const pic = `data:image/svg+xml,${encodeURIComponent(svg)}#?`;
  const at = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
  const s = (id: string, state: string, attributes: object = {}, min = 5) => [id, { entity_id: id, state, attributes, last_changed: at(min), last_updated: at(min) }];
  return Object.fromEntries([s("camera.drive", "idle", { entity_picture: pic }), s("camera.front", "idle", { entity_picture: pic }), s("camera.off", "unavailable"), s("binary_sensor.front_person", "off"),
    s("binary_sensor.drive_person_detected", "on", {}, 0.3), s("binary_sensor.drive_vehicle_detected", "off", {}, 12), s("binary_sensor.drive_animal_detected", "off", {}, 200), s("binary_sensor.drive_package_detected", "off", {}, 9999),
    s("event.drive_vehicle", at(12), { event_type: "detected", license_plate: "AB12CDE" }, 12)]);
}
// Made-up services behind an Uptime Kuma: ?scene=services, with &tunnel to take the tunnel down.
function kumaStates(tunnelDown: boolean) {
  const states: Record<string, any> = {}, entities: Record<string, any> = {}, devices: Record<string, any> = {};
  const at = new Date(Date.now() - 12 * 60_000).toISOString();
  ([["Cloudflare", 14, 100], ["Tunnel", 9, 99.98], ["Proxy", 3, 100], ["Home DNS", 2, 99.2], ["Tailscale", 6, 99.9], ["Blog", 38, 99.94], ["Shop", 52, 99.81], ["Photos", 19, 99.9], ["Films", 24, 99.62], ["Downloads", 9, 98.2], ["Home Assistant", 12, 99.99], ["Code", 13, 99.9]] as [string, number, number][]).forEach(([name, ms, up], i) => {
    const down = name === "Downloads" || (tunnelDown && name === "Tunnel"), slug = name.toLowerCase().replace(/ /g, "_");
    devices[`k${i}`] = { name };
    for (const [key, state, unit] of [["status", down ? "down" : "up"], ["response_time", down ? "unknown" : String(ms), "ms"], ["uptime_30d", String(up), "%"]] as [string, string, string?][]) {
      const id = `sensor.${slug}_${key}`;
      entities[id] = { platform: "uptime_kuma", device_id: `k${i}`, translation_key: key };
      states[id] = { entity_id: id, state, attributes: unit ? { unit_of_measurement: unit } : {}, last_changed: at, last_updated: at };
    }
  });
  return { states, entities, devices };
}
function adsbStates() {
  const planes = [["BAW27K", "A320", 7025, 1800, 3.4, 48, 95], ["EZY81FT", "A21N", 11900, -1500, 9.8, 190, 340], ["GBXYZ", "C172", 2100, 0, 14.2, 280, 120], ["RYR4QU", "B738", 37000, 0, 22.7, 131, 210], ["VIR3N", "B789", 39000, 0, 61, 300, 280]] as [string, string, number, number, number, number, number][];
  const extra = Array.from({ length: 13 }, (_, i) => [28 + i * 7.3, (i * 83) % 360, (i * 131) % 360]);
  const at = (min: number) => ({ receiver_now: Date.now() / 1000 - min * 60, with_position: 18, messages_per_second: 412, range: 231500, range_best: 372000, seen_today: 1284, hours: [31, 22, 14, 9, 6, 11, 38, 74, 96, 110, 104, 98, 101, 95, 107, 112, 118, 109, 97, 88, 70, 59, null, 34], busiest_hour: "2026-12-24T16:00", furthest_today: { distance: 201, flight: "UAE7KT", type: "A388" }, record: { distance: 243, flight: "QTR19", type: "B77W" },
    closest: { value: 3.4, flight: "BAW27K", type: "A320" }, highest: { value: 43000, flight: "NJE4TB", type: "GLEX" }, fastest: { value: 541, flight: "VIR3N", type: "B789" }, military: 1, helicopters: 2, common_type: "A320", new_types: ["C17", "E3CF"], signal: -14.2, noise: -31, strong: 2.5, since: Date.now() / 1000 - 5e5, radar: [...planes.map((p) => [p[4], p[5], p[6]]), ...extra],
    planes: planes.map((p, i) => ({ hex: `40${i}`, flight: p[0], type: p[1], alt: p[2], climb: p[3], distance: p[4], bearing: p[5], track: p[6], emergency: "none", squawk: i === 3 ? "7700" : "1000" })) });
  const s = (id: string, min: number) => [id, { entity_id: id, state: "23", attributes: at(min), last_changed: "", last_updated: "" }];
  return Object.fromEntries([s("sensor.adsb", 0), s("sensor.adsb_old", 14)]);
}
function tailwindStates(serverDown = false) {
  const states: Record<string, any> = {}, entities: Record<string, any> = {}, devices: Record<string, any> = {}, ago = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
  const add = (id: string, name: string, via: string | null, values: Record<string, string>) => {
    devices[id] = { name, via_device_id: via };
    for (const [key, v] of Object.entries(values)) { const e = `${key === "online" ? "binary_sensor" : key === "preview" ? "image" : "sensor"}.${id}_${key}`; entities[e] = { platform: "homelab", device_id: id, translation_key: key };
      states[e] = { entity_id: e, state: serverDown ? "unavailable" : v, attributes: key === "uptime" ? { unit_of_measurement: "h" } : key === "preview" ? { entity_picture: `/dev/${v}` } : {}, last_changed: ago(1), last_updated: ago(1) }; }
  };
  add("tw", "Tailwind", null, { boards_online: "2", boards_total: "4", version: "2026.12.24-abc1234", started: ago(190) });
  add("tw1", "Tailwind Kitchen", "tw", { online: "on", cards: "5", preview: "tailwind-preview.png", firmware: "tailwind-fw-3.0.0", wifi_signal: "-63", uptime: "25.3", last_seen: ago(0) });
  add("tw2", "Tailwind Grandma's sitting room", "tw", { online: "on", cards: "14", firmware: "tailwind-fw-2.10.0", wifi_signal: "-81", uptime: "302", last_seen: ago(0) });
  add("tw3", "Tailwind Office", "tw", { online: "off", cards: "unknown", firmware: "tailwind-fw-3.0.0", wifi_signal: "-70", uptime: "unknown", last_seen: ago(4500) });
  add("tw4", "Tailwind Loft", "tw", { online: "off", cards: "unknown", firmware: "unknown", wifi_signal: "unknown", uptime: "unknown", last_seen: "unknown" });
  return { states, entities, devices };
}
const KUMA = kumaStates(q.has("tunnel"));
const SERVICES = { sections: [
  { name: "Public", address_label: "Public", host: "192.168.0.10", route: ["Cloudflare", "Tunnel", { name: "Proxy" }], services: [
    { name: "Blog", icon: "mdi:post", address: "blog.example.com", port: 8001, links: [{ label: "Admin", text: "Dashboard", url: "blog.example.com/admin" }] }, { name: "Shop", icon: "mdi:cart", address: "shop.example.com", port: 8002 }, { name: "API", address: "api.example.com/v1", port: 8003 }] },
  { name: "Private", address_label: "Lab", host: "192.168.0.10", route: [{ any: [{ name: "Home DNS", when: "At home" }, { name: "Tailscale", when: "Away" }] }, "Proxy"], services: [
    { name: "Photos", group: "Media", icon: "mdi:image-multiple", address: "photos.lab.example.com", port: 8010 }, { name: "Films", group: "Media", icon: "mdi:filmstrip", address: "films.lab.example.com", port: 8011, port_note: "also 8096" },
    { name: "Downloads", group: "Media", icon: "/nowhere/missing.png", address: "downloads.lab.example.com", port: 8012, port_note: "peers 51413" }, { name: "Home Assistant", group: "Server", icon: "mdi:home-assistant", address: "ha.lab.example.com", port: 8123, host: "192.168.0.11" },
    { name: "Code", group: "Server", icon: "mdi:code-tags", address: "code.lab.example.com", port: 8013 }, { name: "Router", group: "Server", icon: "mdi:router-network", address: "router.lab.example.com" }] }] };
const SCENES: Record<string, Scene> = {
  "services": { w: Number(q.get("w") ?? 1376), dark: true, tiles: [{ tag: "halo-services-card", cfg: { type: "custom:halo-services-card", ...SERVICES }, r: 20 }] },
  "nsp-tailwind": { w: 456, dark: true, tiles: [{ ...nsp("tailwind", {}, 8), col: 1, row: 1, c: 12 }, { ...nsp("tailwind", { boards: ["Kitchen", "Loft"] }, 5), col: 1, row: 9, c: 12 }] },
  "nsp-flights": { w: 456, dark: true, over: adsbStates(), tiles: [
    { ...nsp("flights", { entity: "sensor.adsb", services: ["Films", "Downloads"], show: q.get("show")?.split(",") }, 9), col: 1, row: 1, c: 12 }, { ...nsp("flights", { entity: "sensor.adsb_old", count: 2 }, 6), col: 1, row: 10, c: 12 }] },
  "nsp-services": { w: 456, dark: true, tiles: [{ ...nsp("services", { ...SERVICES, favourites: ["Home Assistant", "Photos", "Films"] }, 7) }] },
  // NSPanel Pro, at its 456 px of card width (480 less 12 each side). Rows here are 56 px, so cards are stretched a little.
  nsp: { w: 456, dark: true, tiles: [
    nsp("media", { entity: "media_player.lounge" }, 4),
    nsp("media-presets", { entity: "media_player.lounge", presets: ["Radio 6", "Morning Mix", "Chill Evenings", "Jazz Classics", "Focus"] }, 2),
    nsp("light-presets", { scenes: ["scene.bright", "scene.relax", "scene.movie", "scene.night"] }, 2),
    nsp("thermostat", { entity: "climate.hallway", name: "Nest" }, 2), nsp("thermostat", { entity: "climate.idle", name: "Spa" }, 2),
    nsp("thermostat", { entity: "climate.off", name: "Off" }, 2)] },
  // NSP thermostat: full width with spa buttons, then half columns (stacked) with and without Nest buttons.
  "nsp-plates": { w: 456, dark: true, tiles: [
    { ...nsp("plates", { entity: "event.driveway_vehicle", plates: { "AB12 CDE": "Sam’s car", "CD34 EFG": "Mum", "GH56 JKL": "Ocado van" } }, 4), col: 1, row: 1, c: 12 },
    { ...nsp("plates", { entity: "event.driveway_vehicle", count: 3, plates: { "AB12 CDE": "Sam’s car" } }, 3), col: 1, row: 5, c: 6 },
  ] },
  "nsp-camera": { w: 456, dark: true, over: camStates(), tiles: [
    { ...nsp("camera", { cameras: [{ entity: "camera.drive", name: "Driveway" }, { entity: "camera.front", name: "Front door", triggers: ["binary_sensor.front_person"] }], plates: { "AB12 CDE": "Sam’s car" } }, 6), col: 1, row: 1, c: 12 },
    { ...nsp("camera", { entity: "camera.drive", name: "Driveway", layout: "tile" }, 4), col: 1, row: 7, c: 12 },
    { ...nsp("camera", { entity: "camera.drive", name: "Driveway" }, 6), col: 1, row: 11, c: 6 },
    { ...nsp("camera", { entity: "camera.off", name: "Garden" }, 6), col: 7, row: 11, c: 6 }] },
  "nsp-entity": { w: 456, dark: true, tiles: [
    { tag: "nsp-entity-card", cfg: { type: "custom:nsp-entity-card", entity: "sensor.office_co2", bar: "line", min: 400, max: 1400, colour_rules: [{ above: 800, colour: "orange" }], secondary: ["sensor.office_temp", "sensor.office_humidity"] }, r: 2, col: 1, row: 1, c: 12 },
    { tag: "nsp-entity-card", cfg: { type: "custom:nsp-entity-card", entity: "sensor.office_co2", bar: "dot", min: 400, max: 1400, target: 1000, colour: "teal", secondary: ["sensor.office_temp"] }, r: 2, col: 1, row: 3, c: 12 },
    { tag: "nsp-entity-card", cfg: { type: "custom:nsp-entity-card", entity: "sensor.eco_battery", bar: "segments", colour: "green", markers: [{ entity: "number.eco_min", name: "Min", zone: "below" }, { entity: "number.eco_reserve", name: "Reserve", colour: "blue" }, { entity: "number.eco_max", name: "Max", zone: "above" }] }, r: 2, col: 1, row: 11, c: 12 },
    { tag: "nsp-entity-card", cfg: { type: "custom:nsp-entity-card", entity: "sensor.eco_battery", bar: "line", colour: "green", markers: [{ entity: "number.eco_min", name: "Min", zone: "below" }, { entity: "number.eco_reserve", name: "Reserve", colour: "blue" }, { entity: "number.eco_max", name: "Max", zone: "above" }] }, r: 2, col: 1, row: 13, c: 12 },
    { tag: "nsp-entity-card", cfg: { type: "custom:nsp-entity-card", entity: "sensor.office_co2", layout: "tile", graph: true, colour_rules: [{ above: 800, colour: "orange" }], secondary: ["sensor.office_temp", "sensor.office_humidity"] }, r: 4, col: 1, row: 5, c: 12 },
    { tag: "nsp-entity-card", cfg: { type: "custom:nsp-entity-card", entity: "sensor.solar_power", layout: "half", graph: true, colour: "yellow", name: "Solar", secondary: ["sensor.office_temp"] }, r: 2, col: 1, row: 9, c: 6 },
    { tag: "nsp-entity-card", cfg: { type: "custom:nsp-entity-card", entity: "sensor.water_tank", layout: "half", bar: "segments", colour: "teal", icon: "mdi:water", secondary: ["sensor.water_litres"] }, r: 2, col: 7, row: 9, c: 6 },
  ] },
  "nsp-weather": { w: 456, dark: true, tiles: [
    { tag: "nsp-weather-card", cfg: { type: "custom:nsp-weather-card", wind_direction: "sensor.ws_dir", wind_speed: "sensor.ws_speed", wind_gust: "sensor.ws_gust", rain_today: "sensor.ws_rain_today", rain_rate: "sensor.ws_rain_rate", temperature: "sensor.ws_temp", humidity: "sensor.ws_humidity", pressure: "sensor.ws_pressure", pressure_trend: "sensor.ws_trend" }, r: 4, col: 1, row: 1, c: 12 },
  ] },
  "nsp-update": { w: 456, dark: true, tiles: [
    { tag: "halo-update-card", cfg: { type: "custom:halo-update-card" }, r: 2, col: 1, row: 1, c: 12 },
    { tag: "halo-update-card", cfg: { type: "custom:halo-update-card", entity: "update.halo_new" }, r: 2, col: 1, row: 3, c: 12 },
    { tag: "halo-update-card", cfg: { type: "custom:halo-update-card", entity: "update.halo_busy" }, r: 2, col: 1, row: 5, c: 12 },
    { tag: "halo-update-card", cfg: { type: "custom:halo-update-card", entity: "update.halo_done" }, r: 2, col: 1, row: 7, c: 12 },
    { tag: "halo-update-card", cfg: { type: "custom:halo-update-card", entity: "update.edf_update" }, r: 2, col: 1, row: 9, c: 12 },
    { tag: "halo-update-card", cfg: { type: "custom:halo-update-card", entity: "update.octopus_update" }, r: 2, col: 1, row: 11, c: 12 },
  ] },
  "nsp-energy": { w: 456, dark: true, tiles: [
    { ...nsp("energy", { ...energy, type: "custom:nsp-energy-card", name: "EcoFlow" }, 6), col: 1, row: 1, c: 12 }] },
  "nsp-thermo": { w: 456, dark: true, tiles: [
    { ...nsp("thermostat", { entity: "climate.idle", name: "Hot tub", buttons: [{ entity: "switch.spa_filter", name: "Filter" }, { entity: "switch.spa_bubbles", name: "Bubbles" }, { entity: "lock.spa_panel" }] }, 3), col: 1, row: 1, c: 12 },
    { ...nsp("thermostat", { entity: "climate.hallway", name: "Nest" }, 2), col: 1, row: 4, c: 12 },
    { ...nsp("thermostat", { entity: "climate.hallway", name: "Nest", buttons: [{ preset: "eco" }, { mode: "heat" }] }, 3), col: 1, row: 6, c: 6 },
    { ...nsp("thermostat", { entity: "climate.idle", name: "Hot tub" }, 2), col: 7, row: 6, c: 6 },
    { ...nsp("thermostat", { entity: "climate.off", name: "Living room" }, 2), col: 1, row: 9, c: 8 }] },
  // NSP Light: two tiles side by side, then a room of four.
  "nsp-lights": { w: 456, dark: true, tiles: [
    { ...nsp("light", { entity: "light.dining", name: "Pendants", fitting: "pendant" }, 2), col: 1, row: 1, c: 6 },
    { ...nsp("light", { entity: "light.front", name: "Downlights", fitting: "downlight" }, 2), col: 7, row: 1, c: 6 },
    { ...nsp("area", { name: "Hallway", motion: "binary_sensor.hall_motion", battery: "sensor.hall_motion_battery", override: "switch.hall_hold" }, 1), col: 1, row: 3, c: 12 },
    { ...nsp("light", { name: "Kitchen", motion: "binary_sensor.kitchen_motion", battery: "sensor.kitchen_motion_battery", override: "switch.kitchen_hold", lights: [{ entity: "light.shelf", name: "LED bar", fitting: "strip" }, { entity: "light.hallway", name: "Spotlights", fitting: "spot" },
      { entity: "light.tower", name: "Floor bar", fitting: "bar" }, { entity: "light.garage", fitting: "chandelier" }] }, 5), col: 1, row: 4, c: 12 }] },
  // Every NSP fitting icon, lit in assorted colours, with one off.
  "nsp-fittings": { w: 456, dark: true, tiles: [{ ...nsp("light", { name: "Fittings", lights: (["bloom", "gem", "fairy", "cylinder", "downlight", "hudson", "stick", "strip", "strip_v", "path", "bulb", "spot", "pendant", "lantern", "chandelier", "string"] as const)
    .map((fitting, i) => ({ entity: ["light.pendant", "light.shelf", "light.dining", "light.garden", "light.downlight", "light.tower", "light.hallway", "light.lamp"][i % 8], name: fitting as string, fitting: fitting as string }))
    .concat([{ entity: "light.hall", name: "off: cylinder", fitting: "cylinder" }]) }, 18), col: 1, row: 1, c: 12 }] },
  "vehicle-m140i": one("halo-vehicle-card", m140i, 4),
  "media-nirvana": one("halo-media-card", media, 9, { over: nirvana() }),
  "media-nirvana-compact": one("halo-media-card", media, 2, { over: nirvana() }),
  "energy-balanced": one("halo-energy-card", energy, 10, { over: balanced }),
  "entities-mix": { w: 440, tiles: mixTiles },
  "entities-themes": { w: 440, tiles: themeTiles },
  "entities-graphs": { w: 440, tiles: graphTiles },
  "entities-gauges": { w: 440, tiles: gaugeTiles },
  "entities-onoff": { w: 440, tiles: onoffTiles },
  // A backdrop behind tiles, on a stand-in for the dashboard (its view background reads --lovelace-background). ?now=hh:mm picks the time.
  "backdrop": { w: 440, page: true, tiles: [{ tag: "halo-backdrop-card", cfg: { type: "custom:halo-backdrop-card" }, col: 1, row: 1, c: 12, r: 2 }, ...gaugeTiles.map((t) => ({ ...t, row: (t.row ?? 1) + 2 })),
    { tag: "halo-vehicle-card", cfg: m140i, col: 1, row: 8, c: 12, r: 4 }] },
  "graph-solar": one("halo-graph-card", SOLAR, 6),
  "graph-agile-compact": one("halo-graph-card", AGILE, 2),
  "thermostat-large": one("halo-thermostat-card", th("climate.hallway"), 7),
  "thermostat-compact": one("halo-thermostat-card", th("climate.hallway"), 2),
  // The README preview: three phone columns, stitched side by side (light, then ?dark), on ?bg for the view colour.
  "readme-1": { w: 440, tiles: [
    { tag: "halo-title-card", cfg: { type: "custom:halo-title-card", name: "Sam", weather: "weather.home" }, r: 2 },
    { tag: "halo-weather-card", cfg: { type: "custom:halo-weather-card", entity: "weather.home" }, r: 2 },
    { tag: "halo-thermostat-card", cfg: th("climate.hallway"), r: 7 }] },
  "readme-2": { w: 440, over: balanced, tiles: [
    { tag: "halo-energy-card", cfg: energy, r: 8 },
    { tag: "halo-scenes-card", cfg: scenes, r: 2 },
    { tag: "halo-single-light-card", cfg: { type: "custom:halo-single-light-card", entity: "light.garden", fitting: "path" }, r: 2 }] },
  "readme-3": { w: 440, tiles: [
    { tag: "halo-single-light-card", cfg: { type: "custom:halo-single-light-card", entity: "light.dining", fitting: "pendant" }, r: 2 },
    { tag: "halo-single-light-card", cfg: { type: "custom:halo-single-light-card", entity: "light.hallway", fitting: "downlight" }, r: 2 },
    ...mixTiles.slice(0, 2).map((t) => ({ ...t, row: 5 })),
    { tag: "halo-vehicle-card", cfg: m140i, col: 1, row: 8, c: 12, r: 4 }] },
};

// ?badges renders every badge in rows, day then night, on a stand-in for the dashboard.
const BADGE_ROWS: [string, object][][] = [
  [["halo-thermostat-badge", { entity: "climate.hallway" }], ["halo-thermostat-badge", { entity: "climate.cooling" }], ["halo-thermostat-badge", { entity: "climate.idle" }],
    ["halo-thermostat-badge", { entity: "climate.off" }], ["halo-thermostat-badge", { entity: "climate.range" }], ["halo-thermostat-badge", { entity: "sensor.lounge_temperature" }],
    ["halo-thermostat-badge", { entity: "climate.hallway", show_name: false }]],
  [["halo-gauge-badge", { entity: "sensor.office_co2", min: 400, max: 2000, colour_rules: [{ below: 800, colour: "green" }, { below: 1200, colour: "yellow" }, { colour: "red" }] }],
    ["halo-gauge-badge", { entity: "sensor.soc", name: "Battery", colour_rules: [{ below: 20, colour: "red" }, { below: 50, colour: "orange" }, { colour: "green" }] }],
    ["halo-gauge-badge", { entity: "sensor.soc", name: "Battery", inside: "icon", icon: "mdi:battery", colour: "green" }],
    ["halo-gauge-badge", { entity: "climate.hallway", attribute: "current_humidity", name: "Humidity", inside: "icon", icon: "mdi:water-percent", colour: "blue" }]],
  [["halo-weather-badge", { entity: "weather.home" }], ["halo-weather-badge", { show: "sun" }], ["halo-weather-badge", { entity: "weather.home", show: "rain" }], ["halo-weather-badge", { entity: "weather.night" }]],
  [["halo-boolean-badge", { entity: "light.lamp", on_colour: "ember" }], ["halo-boolean-badge", { entity: "switch.fan" }], ["halo-boolean-badge", { entity: "binary_sensor.back_door", icon: "mdi:door" }],
    ["halo-boolean-badge", { entity: "light.pendant", on_colour: "yellow", icon: "mdi:lightbulb" }], ["halo-boolean-badge", { entity: "light.hall", off_colour: "blue", icon: "mdi:lightbulb-outline" }]],
  ["plain", "light", "dark", "dusk", "ember", "ocean", "aurora", "graphite"].map((theme) => ["halo-thermostat-badge", { entity: "climate.hallway", theme }] as [string, object]),
];
if (q.has("badges")) {
  document.body.style.cssText = "margin:0;padding:24px;display:block;background:transparent";
  for (const dark of [false, true]) {
    const view = document.createElement("div");
    view.className = dark ? "dk" : "";
    view.style.cssText = `padding:20px;margin-bottom:16px;border-radius:16px;display:grid;gap:12px;background:${dark ? "#131417" : "#f0f0f3"}`;
    for (const row of BADGE_ROWS) {
      const r = document.createElement("div"); r.style.cssText = "display:flex;flex-wrap:wrap;gap:8px";
      for (const [tag, cfg] of row) { const b = document.createElement(tag) as any; b.setConfig({ type: `custom:${tag}`, ...cfg }); b.hass = makeHass(dark); r.append(b); }
      view.append(r);
    }
    document.body.append(view);
  }
}

const sceneName = q.get("scene");
if (sceneName && SCENES[sceneName]) {
  const sc = SCENES[sceneName], dark = q.has("dark") || !!sc.dark;
  document.body.style.cssText = `margin:0;padding:32px;display:block;background:${q.has("bg") ? (dark ? "#0e0e11" : "#f2f2f4") : "transparent"}`;
  const grid = document.createElement("div");
  grid.className = dark ? "dk" : "";
  grid.style.cssText = `width:${sc.w}px;display:grid;grid-template-columns:repeat(12,minmax(0,1fr));grid-auto-rows:56px;gap:8px;grid-auto-flow:row dense`;
  for (const t of sc.tiles) {
    const box = document.createElement("div");
    box.style.cssText = `grid-column:${t.col ? `${t.col} / ` : ""}span ${t.c ?? 12};grid-row:${t.row ? `${t.row} / ` : ""}span ${t.r};min-width:0`;
    const card = document.createElement(t.tag) as any;
    card.layout = "grid";
    const hass = makeHass(dark, sc.over) as any;
    if (/services|flights/.test(sceneName)) card.hass = { ...hass, states: { ...hass.states, ...KUMA.states }, entities: KUMA.entities, devices: KUMA.devices };
    if (sceneName === "nsp-tailwind") card.hass = { ...hass, ...tailwindStates(q.has("down")) };
    card.setConfig(t.cfg); if (!card._hass) card.hass = hass;
    box.append(card); grid.append(box);
  }
  if (sc.page) {
    // Like Home Assistant: the view background sits inside the dashboard root, which the backdrop paints.
    const root = document.createElement("hui-root"), shadow = root.attachShadow({ mode: "open" });
    const view = document.createElement("div");
    view.style.cssText = `padding:24px;border-radius:16px;background:var(--lovelace-background, ${dark ? "#0e0e11" : "#f2f2f4"})`;
    view.append(grid); shadow.append(view); document.body.append(root);
  } else document.body.append(grid);
} else if (!q.has("badges")) for (const s of specs) {
  if (only && !only.split(",").includes(s.id)) continue;
  const cell = document.createElement("div"); cell.className = "cell" + (s.dark ? " dk" : "");
  cell.innerHTML = `<div class="cap">${s.title}</div>`;
  const box = document.createElement("div"); box.style.cssText = `width:${s.w}px;${s.h ? `height:${s.h}px` : ""}`;
  const card = document.createElement(s.tag) as any;
  card.setConfig(s.cfg); card.hass = makeHass(!!s.dark, s.over); s.setup?.(card);
  box.append(card); cell.append(box); document.body.append(cell);
}
