import { HaloEnergyCard } from "./cards/energy/halo-energy-card";
import { HaloEnergyCardEditor } from "./cards/energy/editor";
import { HaloMediaCard } from "./cards/media/halo-media-card";
import { HaloMediaCardEditor } from "./cards/media/editor";
import { HaloLightCard } from "./cards/light/halo-light-card";
import { HaloLightCardEditor } from "./cards/light/editor";
import { HaloSingleLightCard } from "./cards/single-light/halo-single-light-card";
import { HaloSingleLightCardEditor } from "./cards/single-light/editor";
import { HaloScenesCard } from "./cards/scenes/halo-scenes-card";
import { HaloScenesCardEditor } from "./cards/scenes/editor";
import { HaloEntityCard } from "./cards/entity/halo-entity-card";
import { HaloEntityCardEditor } from "./cards/entity/editor";
import { HaloSvgIcon } from "./cards/entity/svg-icon";
import { HaloWeatherCard } from "./cards/weather/halo-weather-card";
import { HaloWeatherCardEditor } from "./cards/weather/editor";
import { HaloGraphCard } from "./cards/graph/halo-graph-card";
import { HaloGraphCardEditor } from "./cards/graph/editor";
import { HaloThermostatCard } from "./cards/thermostat/halo-thermostat-card";
import { HaloThermostatCardEditor } from "./cards/thermostat/editor";
import { HaloSizeCard } from "./cards/size/halo-size-card";
import { HaloVehicleCard } from "./cards/vehicle/halo-vehicle-card";
import { HaloVehicleCardEditor } from "./cards/vehicle/editor";
import { HaloTodayCard } from "./cards/today/halo-today-card";
import { HaloTodayCardEditor } from "./cards/today/editor";
import { HaloTitleCard } from "./cards/title/halo-title-card";
import { HaloTitleCardEditor } from "./cards/title/editor";
import { HaloBackdropCard } from "./cards/backdrop/halo-backdrop-card";
import { HaloBackdropCardEditor } from "./cards/backdrop/editor";
import { NspMediaCard } from "./cards/nsp/nsp-media-card";
import { NspMediaPresetsCard } from "./cards/nsp/nsp-media-presets-card";
import { NspLightPresetsCard } from "./cards/nsp/nsp-light-presets-card";
import { NspThermostatCard } from "./cards/nsp/nsp-thermostat-card";
import { NspEnergyCard } from "./cards/nsp/nsp-energy-card";
import { NspEntityCard } from "./cards/nsp/nsp-entity-card";
import { NspWeatherCard } from "./cards/nsp/nsp-weather-card";
import { NspAreaCard, NspLightCard, NspSectionHeaderCard } from "./cards/nsp/nsp-light-card";
import { NspPageHeaderCard } from "./cards/nsp/nsp-page-header-card";
import { NspPlatesCard } from "./cards/nsp/nsp-plates-card";
import { NspCameraCard } from "./cards/nsp/nsp-camera-card";
import { NspUsageCard } from "./cards/nsp/nsp-usage-card";
import { NspFlightsCard } from "./cards/nsp/nsp-flights-card";
import { NspTailwindCard } from "./cards/nsp/nsp-tailwind-card";
import { NspServicesCard } from "./cards/nsp/nsp-services-card";
import { HaloServicesCard } from "./cards/services/halo-services-card";
import { HaloUpdateCard } from "./cards/nsp/halo-update-card";
import { NspPageHeaderCardEditor, NspUsageCardEditor, NspEnergyCardEditor, NspAreaCardEditor, NspSectionHeaderCardEditor, NspLightCardEditor, NspLightPresetsCardEditor, NspMediaCardEditor, NspMediaPresetsCardEditor, NspPlatesCardEditor, NspThermostatCardEditor, HaloUpdateCardEditor, NspEntityCardEditor, NspCameraCardEditor, HaloServicesCardEditor, NspServicesCardEditor, NspFlightsCardEditor, NspTailwindCardEditor, NspWeatherCardEditor } from "./cards/nsp/editors";
import { HaloBooleanBadge, HaloGaugeBadge, HaloThermostatBadge, HaloWeatherBadge } from "./cards/badges/halo-badges";
import { HaloBooleanBadgeEditor, HaloGaugeBadgeEditor, HaloThermostatBadgeEditor, HaloWeatherBadgeEditor } from "./cards/badges/editors";

import { VERSION } from "./version";
export { VERSION };

// Focus rings only for keyboard users: Tab turns them on, any tap or click turns them off again. Touch screens (the
// NSPanel) otherwise ring whatever was last tapped. The cards read --halo-focus, which reaches into their shadow roots.
if (typeof window !== "undefined" && !(window as unknown as { __haloFocus?: boolean }).__haloFocus) {
  (window as unknown as { __haloFocus?: boolean }).__haloFocus = true;
  const ring = (w: string) => document.documentElement.style.setProperty("--halo-focus", w);
  window.addEventListener("keydown", (e) => { if (e.key === "Tab") ring("2px"); }, true);
  window.addEventListener("pointerdown", () => ring("0px"), true);
}

// Each card stands alone: its own element, config and editor. Use any of them without the others.
const CARDS: [string, CustomElementConstructor, string, CustomElementConstructor, string, string][] = [
  ["halo-energy-card", HaloEnergyCard, "halo-energy-card-editor", HaloEnergyCardEditor, "Halo Energy", "EcoFlow Stream energy card: live flows, history graphs, backup reserve and operating mode."],
  ["halo-media-card", HaloMediaCard, "halo-media-card-editor", HaloMediaCardEditor, "Halo Media", "Sonos and other players: colours from the album art, transport, volume, speaker groups and favourites."],
  ["halo-vehicle-card", HaloVehicleCard, "halo-vehicle-card-editor", HaloVehicleCardEditor, "Halo Vehicle", "Compact car card: level bar, range, odometer, lock or charging, and where it is."],
  ["halo-thermostat-card", HaloThermostatCard, "halo-thermostat-card-editor", HaloThermostatCardEditor, "Halo Thermostat", "Nest-style thermostat: a dial that glows orange or blue, target and room temperature, and the modes you choose."],
  ["halo-weather-card", HaloWeatherCard, "halo-weather-card-editor", HaloWeatherCardEditor, "Halo Weather", "Weather: temperature and conditions, with details and the next hours, or a row per day. Needs a weather entity such as Met.no."],
  ["halo-graph-card", HaloGraphCard, "halo-graph-card-editor", HaloGraphCardEditor, "Halo Graph", "Up to four figures over a chart of history, forecasts and rates: lines, shaded areas and coloured bars, today and tomorrow or any number of hours. Starts as Solar forecast or Agile rates."],
  ["halo-scenes-card", HaloScenesCard, "halo-scenes-card-editor", HaloScenesCardEditor, "Halo Scenes", "A compact row of scene, script or button shortcuts."],
  ["halo-entity-card", HaloEntityCard, "halo-entity-card-editor", HaloEntityCardEditor, "Halo Entity", "One reading as a small or large tile: the state or any attribute, your own icon, a line below, colours by value and an optional history graph."],
  ["halo-light-card", HaloLightCard, "halo-light-card-editor", HaloLightCardEditor, "Halo Lights", "Several lights as tiles: downlights, pendants and light bars that glow in the light's own colour and brightness."],
  ["halo-single-light-card", HaloSingleLightCard, "halo-single-light-card-editor", HaloSingleLightCardEditor, "Halo Light", "One light: on and off, brightness, warmth, colour and presets, with a lit picture of the fitting or any icon. Full, a compact bar, or a 6 × 2 mini tile."],
  ["halo-today-card", HaloTodayCard, "halo-today-card-editor", HaloTodayCardEditor, "Halo Today", "Today at a glance: your next events, the weather, bins, low vehicles, cheap Agile slots and what's playing, ordered by what matters now, under a greeting that can be polite, cheeky or rude."],
  ["halo-title-card", HaloTitleCard, "halo-title-card-editor", HaloTitleCardEditor, "Halo Title", "A greeting with the date and weather, the day as a big number, or a section heading with a subtitle and entity chips."],
  ["halo-backdrop-card", HaloBackdropCard, "halo-backdrop-card-editor", HaloBackdropCardEditor, "Halo Backdrop", "Paints the view's background with a sky that follows the sun, from first light to an aurora at night, with an optional daylight tile: time to sunset and since sunrise."],
  ["halo-services-card", HaloServicesCard, "halo-services-card-editor", HaloServicesCardEditor, "Halo Services", "Your self-hosted services from Uptime Kuma: status, uptime, addresses and ports, under the route they share, such as Cloudflare, tunnel and proxy."],
  // For the NSPanel Pro wall panel.
  ["nsp-media-card", NspMediaCard, "nsp-media-card-editor", NspMediaCardEditor, "NSP Media", "For the NSPanel Pro: artwork, track, volume, transport and song progress for one player."],
  ["nsp-media-presets-card", NspMediaPresetsCard, "nsp-media-presets-card-editor", NspMediaPresetsCardEditor, "NSP Media Presets", "For the NSPanel Pro: Sonos favourites in a row that scrolls sideways."],
  ["nsp-light-presets-card", NspLightPresetsCard, "nsp-light-presets-card-editor", NspLightPresetsCardEditor, "NSP Light Presets", "For the NSPanel Pro: a row of scenes that light up for 10 seconds when tapped."],
  ["nsp-light-card", NspLightCard, "nsp-light-card-editor", NspLightCardEditor, "NSP Light", "For the NSPanel Pro: a light as a tile with a line icon for its fitting, or a room of them under a heading with motion, battery and an override pin. Tap switches, slide sideways to dim."],
  ["nsp-page-header-card", NspPageHeaderCard, "nsp-page-header-card-editor", NspPageHeaderCardEditor, "NSP Page Header", "For the top of a page: a large title, the time and date, and a few statuses of your choice that turn amber when they need you."],
  ["nsp-section-header-card", NspSectionHeaderCard, "nsp-section-header-card-editor", NspSectionHeaderCardEditor, "NSP Section Header", "For the NSPanel Pro: a section's name on one slim line, with up to three readings of your choice, such as motion or a battery, and a pin for an override switch."],
  ["halo-update-card", HaloUpdateCard, "halo-update-card-editor", HaloUpdateCardEditor, "Halo Update", "One update in one slot: Halo Cards itself by default, or any update entity such as an integration from the Marketplace. Check, install, then reload or restart to finish."],
  ["nsp-plates-card", NspPlatesCard, "nsp-plates-card-editor", NspPlatesCardEditor, "NSP Plates", "For the NSPanel Pro: the last few number plates UniFi Protect read, newest first. Plates you name show on yellow with their name."],
  ["nsp-weather-card", NspWeatherCard, "nsp-weather-card-editor", NspWeatherCardEditor, "NSP Weather station", "For the NSPanel Pro: your weather station in two slots, a line drawing of the mast with each part tied to its reading (wind, direction, rain, temperature)."],
  ["nsp-camera-card", NspCameraCard, "nsp-camera-card-editor", NspCameraCardEditor, "NSP Camera", "For the NSPanel Pro: stills that go live on a tap, over the latest triggers such as a person or vehicle. With several cameras it turns to the one that has just triggered."],
  ["nsp-services-card", NspServicesCard, "nsp-services-card-editor", NspServicesCardEditor, "NSP Services", "For the NSPanel Pro: how many services are up, the routes to them, and a short list with anything down first. Needs Uptime Kuma."],
  ["nsp-flights-card", NspFlightsCard, "nsp-flights-card-editor", NspFlightsCardEditor, "NSP Flights", "For the NSPanel Pro: what your ADS-B receiver hears. Aircraft now and today, a small radar, the last 24 hours and the nearest few. Needs the HomeLab integration."],
  ["nsp-tailwind-card", NspTailwindCard, "nsp-tailwind-card-editor", NspTailwindCardEditor, "NSP Tailwind", "For the NSPanel Pro: your Tailwind LED boards. Which are online, cards in the deck, firmware and Wi-Fi. Needs the HomeLab integration."],
  ["nsp-usage-card", NspUsageCard, "nsp-usage-card-editor", NspUsageCardEditor, "NSP Usage", "For the NSPanel Pro: daily gas use as bars, in kWh or money, from Home Assistant's own history. Finds the gas meter in your Energy dashboard by itself."],
  ["nsp-energy-card", NspEnergyCard, "nsp-energy-card-editor", NspEnergyCardEditor, "NSP Energy", "For the NSPanel Pro: your EcoFlow STREAM with its light strip filled to the charge, solar, grid and house power, the operating mode and a backup reserve slider."],
  ["nsp-entity-card", NspEntityCard, "nsp-entity-card-editor", NspEntityCardEditor, "NSP Entity", "For the NSPanel Pro: one reading as a row, a two-slot tile or a half tile, with an optional progress bar, history graph and up to three secondary readings."],
  ["nsp-thermostat-card", NspThermostatCard, "nsp-thermostat-card-editor", NspThermostatCardEditor, "NSP Thermostat", "For the NSPanel Pro: target temperature, orange while heating. Tap the name to turn it on or off."],
];

// Badges for the row at the top of a view (badges:), registered the same way under window.customBadges.
const BADGES: [string, CustomElementConstructor, string, CustomElementConstructor, string, string][] = [
  ["halo-thermostat-badge", HaloThermostatBadge, "halo-thermostat-badge-editor", HaloThermostatBadgeEditor, "Halo Thermostat badge", "A mini thermostat dial with the room temperature in the middle, glowing while it heats or cools. Takes a climate entity or a temperature sensor."],
  ["halo-gauge-badge", HaloGaugeBadge, "halo-gauge-badge-editor", HaloGaugeBadgeEditor, "Halo Gauge badge", "Any number between a min and max as a small ring, with the value or the icon inside, coloured by value."],
  ["halo-weather-badge", HaloWeatherBadge, "halo-weather-badge-editor", HaloWeatherBadgeEditor, "Halo Weather badge", "The temperature now, the next sunrise or sunset, or today's chance of rain."],
  ["halo-boolean-badge", HaloBooleanBadge, "halo-boolean-badge-editor", HaloBooleanBadgeEditor, "Halo On/Off badge", "On or off: pressed in when on, with a colour or gradient for each state. Tap toggles."],
];

declare global { interface Window { customCards?: Record<string, unknown>[]; customBadges?: Record<string, unknown>[] } }
window.customCards ||= [];
// Custom SVG icons (Entity card and its editor).
if (!customElements.get("halo-svg-icon")) customElements.define("halo-svg-icon", HaloSvgIcon);
// Test card: shows its own pixel size and the window it is on. Has no editor.
if (!customElements.get("halo-size-card")) customElements.define("halo-size-card", HaloSizeCard);
window.customCards ||= [];
if (!window.customCards.some((c) => c.type === "halo-size-card")) window.customCards.push({ type: "halo-size-card", name: "Halo Size Test", description: "Shows the card's pixel size and the screen it is on. For finding what fits a wall panel.", preview: true });

// NSP Section Header's name until 0.51.0: still works, but isn't offered in the card picker.
if (!customElements.get("nsp-area-card-editor")) customElements.define("nsp-area-card-editor", NspAreaCardEditor);
if (!customElements.get("nsp-area-card")) customElements.define("nsp-area-card", NspAreaCard);

for (const [tag, cls, editorTag, editor, name, description] of CARDS) {
  if (!customElements.get(tag)) customElements.define(tag, cls);
  if (!customElements.get(editorTag)) customElements.define(editorTag, editor);
  if (!window.customCards.some((c) => c.type === tag)) window.customCards.push({ type: tag, name, description, preview: true });
}

window.customBadges ||= [];
for (const [tag, cls, editorTag, editor, name, description] of BADGES) {
  if (!customElements.get(tag)) customElements.define(tag, cls);
  if (!customElements.get(editorTag)) customElements.define(editorTag, editor);
  if (!window.customBadges.some((c) => c.type === tag)) window.customBadges.push({ type: tag, name, description, preview: true });
}

console.info(`%c HALO-CARDS %c ${VERSION} `, "background:#111;color:#fff;border-radius:3px 0 0 3px", "background:#3ee08a;color:#111;border-radius:0 3px 3px 0");
