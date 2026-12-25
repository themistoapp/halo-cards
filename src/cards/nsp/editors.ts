import type { NspEntityConfig, NspMarker, NspSecondary } from "./entity-logic";
import type { NspEnergyConfig } from "./energy-logic";
import { LABELS as ENERGY_LABELS, ent } from "../energy/editor";
import { DEFAULT_STATS, EXTRAS, type NspFlightsConfig } from "./flights-logic";
import { statusesOf, type NspPageHeaderConfig, type NspStatus } from "./page-logic";
import { COLOURS, type NspUsageConfig } from "./usage-logic";
import type { NspTailwindConfig } from "./tailwind-logic";
import type { NspWeatherConfig } from "./weather-logic";
import type { NspServicesConfig, ServicesConfig } from "../services/logic";
import { camerasOf, type NspCamera, type NspCameraConfig } from "./camera-logic";
import { LitElement, css, html } from "lit";
import { state } from "lit/decorators.js";
import type { HomeAssistant } from "../../shared/types";
import { favouritesOf } from "../media/logic";
import { allRowsOf, type SceneRow } from "../scenes/logic";
import { FITTING_NAMES, LIGHT_ICONS } from "./light-icons";
import { HEADER_PARTS, allItemsOf, type NspHeaderItem, THERMO_ICONS, allLightRowsOf, isRoom, type NspThermoButton, type NspThermostatConfig, type NspLightConfig, type NspLightPresetsConfig, type NspLightRow, type NspMediaPresetsConfig, type NspPlatesConfig, type HaloUpdateConfig } from "./logic";

type Field = { name: string; required?: boolean; selector?: unknown; type?: string; schema?: Field[]; title?: string; flatten?: boolean };
const entity = (domain: string | string[]): Field => ({ name: "entity", required: true, selector: { entity: { domain } } });
const NAME: Field = { name: "name", selector: { text: {} } };

abstract class NspEditor<C extends { type: string }> extends LitElement {
  @state() protected _config?: C;
  @state() hass?: HomeAssistant;
  protected labels: Record<string, string> = {};
  setConfig(config: C) { this._config = config; }
  protected emit(config: C) {
    this._config = config;
    this.dispatchEvent(new CustomEvent("config-changed", { detail: { config }, bubbles: true, composed: true }));
  }
  form(data: unknown, schema: Field[], changed: (v: any) => void, labels = this.labels) {
    return html`<ha-form .hass=${this.hass} .data=${data} .schema=${schema} .computeLabel=${(s: Field) => labels[s.name] ?? s.name}
      @value-changed=${(e: CustomEvent) => { e.stopPropagation(); changed(e.detail.value); }}></ha-form>`;
  }
  protected abstract schema(): Field[];
  override render() { return this.hass && this._config ? this.form(this._config, this.schema(), (v) => this.emit(v)) : html``; }
}

export class NspEnergyCardEditor extends NspEditor<NspEnergyConfig> {
  protected override labels = ENERGY_LABELS;
  protected schema(): Field[] {
    const flip = (name: string): Field => ({ name, selector: { boolean: {} } }), text = (name: string): Field => ({ name, selector: { text: {} } });
    return [NAME, ent("battery_soc", "sensor"), ent("battery_power", "sensor"), flip("battery_invert"), ent("solar_power", "sensor"), ent("grid_power", "sensor"), flip("grid_invert"), ent("home_power", "sensor"),
      { type: "expandable", name: "", flatten: true, title: "Reserve and mode", schema: [ent("reserve_entity", "number"), ent("mode_entity", "select"), ent("mode_self_entity", ["switch", "input_boolean"]), ent("mode_ai_entity", ["switch", "input_boolean"]), text("mode_self"), text("mode_ai")] },
      { name: "idle_watts", selector: { number: { min: 0, max: 200, mode: "box", unit_of_measurement: "W" } } }];
  }
}

export class NspMediaCardEditor extends NspEditor<{ type: string }> {
  protected override labels = { entity: "Media player", name: "Player name (optional)" };
  protected schema() { return [entity("media_player"), NAME]; }
}

export class NspMediaPresetsCardEditor extends NspEditor<NspMediaPresetsConfig> {
  protected override labels = { entity: "Media player", presets: "Presets, in order (empty: the first twelve favourites)", favourites_entity: "Sonos favourites sensor (optional)" };
  protected schema(): Field[] {
    const names = [...new Set(favouritesOf(this.hass!, { ...this._config!, favourites_include: undefined } as never).map((f) => f.name))];
    // Presets written by hand as objects can't be shown in a list of names, so leave those to YAML.
    const custom = this._config!.presets?.some((p) => typeof p !== "string");
    return [entity("media_player"), ...(custom ? [] : [{ name: "presets", selector: { select: { multiple: true, reorder: true, mode: "dropdown", options: names } } }]),
      { name: "favourites_entity", selector: { entity: { domain: "sensor" } } }];
  }
}

const ROW: Field[] = [entity(["scene", "script", "button", "input_button"]), { type: "grid", name: "", schema: [NAME, { name: "icon", selector: { icon: {} } }] }];

const LIST_CSS = css`
  .row { margin-top: 12px; padding: 12px; border: 1px solid var(--divider-color); border-radius: 12px; }
  .bar { display: flex; justify-content: flex-end; gap: 4px; margin-top: 4px; }
  button { font: inherit; cursor: pointer; border: 0; border-radius: 8px; padding: 6px 10px; background: var(--secondary-background-color); color: var(--primary-text-color); }
  button:disabled { opacity: .4; cursor: default; }
  .add { margin-top: 12px; background: var(--primary-color); color: var(--text-primary-color, #fff); }
`;

/** Rows in boxes with Up, Down and Remove, and an Add button under them. */
function rowList<R>(ed: NspEditor<any>, rows: R[], schema: Field[], set: (rows: R[]) => void, add: string, blank: R, labels?: Record<string, string>) {
  const swap = (i: number, j: number) => { const n = [...rows]; [n[i], n[j]] = [n[j], n[i]]; set(n); };
  return html`${rows.map((r, i) => html`<div class="row">${ed.form(r, schema, (v: R) => set(rows.map((x, j) => (j === i ? v : x))), labels)}
      <div class="bar"><button ?disabled=${i === 0} @click=${() => swap(i, i - 1)}>Up</button><button ?disabled=${i === rows.length - 1} @click=${() => swap(i, i + 1)}>Down</button>
        <button @click=${() => set(rows.filter((_, j) => j !== i))}>Remove</button></div></div>`)}
    <button class="add" @click=${() => set([...rows, blank])}>${add}</button>`;
}

export class NspLightPresetsCardEditor extends NspEditor<NspLightPresetsConfig> {
  static override styles = LIST_CSS;
  protected override labels = { entity: "Scene, script or button", name: "Name", icon: "Icon" };
  protected schema(): Field[] { return ROW; }
  override render() {
    if (!this.hass || !this._config) return html``;
    return rowList(this, allRowsOf({ type: "", scenes: this._config.scenes }), this.schema(), (scenes) => this.emit({ ...this._config!, scenes }), "Add preset", { entity: "" } as SceneRow);
  }
}

const FITTING: Field = { name: "fitting", selector: { select: { mode: "dropdown", options: FITTING_NAMES.map((value) => ({ value, label: LIGHT_ICONS[value].label })) } } };
const ACTION = (name: string): Field => ({ name, selector: { ui_action: {} } });
const LIGHT: Field[] = [{ ...entity("light") }, { type: "grid", name: "", schema: [NAME, FITTING] }, { name: "icon", selector: { icon: {} } },
  { type: "expandable", name: "", flatten: true, title: "Tap and hold", schema: [ACTION("tap_action"), ACTION("hold_action")] }];
/** The heading over a room: motion, its battery and the hold pin, each with its own tap and hold. */
const HEADER: Field[] = [
  { name: "motion", selector: { entity: { domain: "binary_sensor" } } },
  { name: "battery", selector: { entity: { domain: ["sensor", "binary_sensor"] } } },
  { name: "override", selector: { entity: { domain: ["switch", "input_boolean"] } } },
  { type: "expandable", name: "", flatten: true, title: "Tap and hold on the header", schema: HEADER_PARTS.flatMap((p) => [ACTION(`${p}_tap_action`), ACTION(`${p}_hold_action`)]) },
];
/** Any other reading in the heading. */
const HEADER_ITEM: Field[] = [
  { name: "entity", required: true, selector: { entity: {} } },
  { type: "grid", name: "", schema: [{ name: "icon", selector: { icon: {} } },
    { name: "colour", selector: { select: { mode: "dropdown", custom_value: true, options: ["orange", "blue", "green", "red", "yellow", "teal", "white"] } } }] },
  { type: "expandable", name: "", flatten: true, title: "Tap and hold", schema: [ACTION("tap_action"), ACTION("hold_action")] },
];
const ITEM_LABELS = { entity: "Entity", icon: "Icon (optional)", colour: "Colour (optional)", tap_action: "Tap (default more-info)", hold_action: "Hold" };
const itemList = (ed: NspEditor<any>, cfg: NspLightConfig, set: (c: NspLightConfig) => void) => html`<h4>Readings beside the name (up to three show)</h4>
  ${rowList(ed, allItemsOf(cfg), HEADER_ITEM, (items) => set(clean({ ...cfg, items: items.length ? items.map(clean) : undefined })), "Add reading", { entity: "" } as NspHeaderItem, ITEM_LABELS)}`;
const HEADER_LABELS = {
  motion: "Motion or occupancy sensor (optional)", battery: "Its battery (optional)", override: "Override switch: the pin (optional)",
  motion_tap_action: "Motion: tap (default more-info)", motion_hold_action: "Motion: hold",
  battery_tap_action: "Battery: tap (default more-info)", battery_hold_action: "Battery: hold",
  override_tap_action: "Pin: tap (default toggle)", override_hold_action: "Pin: hold (default more-info)",
  tap_action: "Tap (default: switch the light)", hold_action: "Hold (default more-info)",
};

export class NspLightCardEditor extends NspEditor<NspLightConfig> {
  static override styles = [LIST_CSS, css`.mode { margin-top: 12px; } h4 { margin: 20px 0 0; font-weight: 500; }`];
  protected override labels: Record<string, string> = { entity: "Light", name: "Name (optional)", fitting: "Fitting (icon)", icon: "Or any icon (optional)", room: "Room name (optional)", ...HEADER_LABELS };
  protected schema(): Field[] { return LIGHT; }
  override render() {
    if (!this.hass || !this._config) return html``;
    const cfg = this._config;
    if (!isRoom(cfg)) {
      const { lights: _, ...single } = cfg;
      return html`${this.form(single, LIGHT, (v) => this.emit({ ...cfg, ...v }))}
        <button class="mode" @click=${() => { const { entity: e, name, fitting, icon, ...rest } = cfg; this.emit({ ...rest, lights: [{ entity: e ?? "", name, fitting, icon }].map(clean) }); }}>Make it a room of several lights</button>`;
    }
    return html`${this.form({ ...cfg, room: cfg.name ?? "" }, [{ name: "room", selector: { text: {} } }, ...HEADER], ({ room, ...v }) => this.emit(clean({ ...cfg, ...v, name: room || undefined })))}
      ${itemList(this, cfg, (c) => this.emit(c))}
      <h4>Lights</h4>
      ${rowList(this, allLightRowsOf(cfg), LIGHT, (lights) => this.emit({ ...cfg, lights: lights.map(clean) }), "Add light", { entity: "" } as NspLightRow)}`;
  }
}

export class NspSectionHeaderCardEditor extends NspEditor<NspLightConfig> {
  static override styles = [LIST_CSS, css`h4 { margin: 20px 0 0; font-weight: 500; }`];
  protected override labels: Record<string, string> = { ...HEADER_LABELS, name: "Name" };
  /** Motion and battery only when the card already has them: a new one adds them as readings. */
  protected schema(): Field[] {
    const cfg = this._config!, old = (["motion", "battery"] as const).filter((p) => cfg[p]);
    const parts = [...old, "override" as const];
    return [NAME, ...HEADER.filter((f) => parts.includes(f.name as never)),
      { type: "expandable", name: "", flatten: true, title: "Tap and hold", schema: parts.flatMap((p) => [ACTION(`${p}_tap_action`), ACTION(`${p}_hold_action`)]) }];
  }
  override render() {
    if (!this.hass || !this._config) return html``;
    const cfg = this._config;
    return html`${this.form(cfg, this.schema(), (v) => this.emit(clean({ ...cfg, ...v })))}${itemList(this, cfg, (c) => this.emit(c))}`;
  }
}
const STATUS: Field[] = [...HEADER_ITEM.slice(0, 2),
  { type: "expandable", name: "", flatten: true, title: "When it shows, and when it turns amber", schema: [{ name: "hide_when", selector: { text: {} } }, { name: "warn_when", selector: { text: {} } },
    { type: "grid", name: "", schema: ["warn_above", "warn_below"].map((name) => ({ name, selector: { number: { mode: "box", step: "any" } } })) }] },
  ...HEADER_ITEM.slice(2)];
const STATUS_LABELS = { ...ITEM_LABELS, hide_when: "Hide while the state is (such as 0, off)", warn_when: "Amber while the state is (such as on, open)", warn_above: "Amber above", warn_below: "Amber below" };
export class NspPageHeaderCardEditor extends NspEditor<NspPageHeaderConfig> {
  static override styles = [LIST_CSS, css`h4 { margin: 20px 0 0; font-weight: 500; }`];
  protected override labels = { name: "Title" };
  protected schema(): Field[] { return [NAME]; }
  override render() {
    if (!this.hass || !this._config) return html``;
    const cfg = this._config;
    return html`${this.form(cfg, this.schema(), (v) => this.emit(clean({ ...cfg, ...v })))}<h4>Statuses, most important first (as many show as fit beside the title)</h4>
      ${rowList(this, statusesOf(cfg), STATUS, (s) => this.emit(clean({ ...cfg, statuses: s.length ? s.map(clean) : undefined })), "Add status", { entity: "" } as NspStatus, STATUS_LABELS)}`;
  }
}
export class NspAreaCardEditor extends NspSectionHeaderCardEditor {}

/** A button under the thermostat. */
const THERMO_BUTTON: Field[] = [
  { name: "entity", selector: { entity: {} } },
  { type: "grid", name: "", schema: [
    { name: "mode", selector: { select: { mode: "dropdown", custom_value: true, options: ["heat", "cool", "heat_cool", "auto", "dry", "fan_only"] } } },
    { name: "preset", selector: { select: { mode: "dropdown", custom_value: true, options: ["eco", "away", "comfort", "boost", "sleep"] } } }] },
  { type: "grid", name: "", schema: [NAME,
    { name: "icon", selector: { select: { mode: "dropdown", custom_value: true, options: THERMO_ICONS.map((value) => ({ value, label: value.charAt(0).toUpperCase() + value.slice(1) })) } } }] },
  { name: "colour", selector: { select: { mode: "dropdown", custom_value: true, options: ["blue", "orange", "green", "red", "white"] } } },
  { type: "expandable", name: "", flatten: true, title: "Tap and hold", schema: [{ name: "tap_action", selector: { ui_action: {} } }, { name: "hold_action", selector: { ui_action: {} } }] },
];

export class HaloUpdateCardEditor extends NspEditor<HaloUpdateConfig> {
  protected override labels = { entity: "Update entity (empty: Halo Cards itself)", name: "Name (optional; the update's own title otherwise)" };
  protected schema(): Field[] { return [{ name: "entity", selector: { entity: { domain: "update" } } }, NAME]; }
}

export class NspPlatesCardEditor extends NspEditor<NspPlatesConfig> {
  protected override labels = { entity: "Plate camera's Vehicle event entity", name: "Heading (optional)", count: "Cars to list", plates: "Plates you know, one per line as  AB12 CDE: Sam's car", tap_action: "Tap a row" };
  protected schema(): Field[] {
    return [entity("event"), NAME, { name: "count", selector: { number: { min: 1, max: 10, mode: "box" } } }, { name: "plates", selector: { object: {} } },
      { name: "tap_action", selector: { ui_action: {} } }];
  }
}

const CAMERA: Field[] = [entity("camera"), NAME];
const CAMERA_TRIGGERS: Field = { name: "triggers", selector: { entity: { multiple: true, domain: ["binary_sensor", "event"] } } };

export class NspCameraCardEditor extends NspEditor<NspCameraConfig> {
  static override styles = [LIST_CSS, css`h4 { margin: 20px 0 0; font-weight: 500; }`];
  protected override labels = {
    entity: "Camera", name: "Name (optional)", triggers: "Triggers (empty: the camera's own person, vehicle, animal, package and doorbell sensors)",
    layout: "Layout", fit: "Picture", count: "Triggers to show", refresh: "Seconds between pictures", live_seconds: "Seconds of live video after a tap (0: until tapped)",
    auto_focus: "Switch to the camera that has just triggered", plates: "Plates you know, one per line as  AB12 CDE: Sam's car", tap_action: "Tap the picture (default: live video)", hold_action: "Hold the picture",
  };
  protected schema(): Field[] {
    return [
      { type: "grid", name: "", schema: [
        { name: "layout", selector: { select: { mode: "dropdown", options: [{ value: "large", label: "Large (three slots, whole picture)" }, { value: "tile", label: "Tile (two slots, cropped)" }] } } },
        { name: "fit", selector: { select: { mode: "dropdown", options: [{ value: "cover", label: "Fill the card" }, { value: "contain", label: "Whole picture, with bars" }] } } }] },
      { type: "grid", name: "", schema: [{ name: "count", selector: { number: { min: 1, max: 6, mode: "box" } } }, { name: "refresh", selector: { number: { min: 1, max: 300, mode: "box" } } }] },
      { name: "live_seconds", selector: { number: { min: 0, max: 3600, mode: "box" } } },
      { name: "auto_focus", selector: { boolean: {} } },
      { name: "plates", selector: { object: {} } },
      { type: "expandable", name: "", flatten: true, title: "Tap and hold", schema: [{ name: "tap_action", selector: { ui_action: {} } }, { name: "hold_action", selector: { ui_action: {} } }] },
    ];
  }
  override render() {
    if (!this.hass || !this._config) return html``;
    const { entity: _e, name: _n, triggers: _t, cameras, ...rest } = this._config;
    // Rows just added have no camera yet, so read the list as written once there is one.
    const cams = cameras ? cameras.map((c) => (typeof c === "string" ? { entity: c } : c)) : camerasOf(this._config);
    // Triggers with their own name, icon or state can't be shown in an entity picker, so leave those to YAML.
    const custom = cams.some((c) => c.triggers?.some((t) => typeof t !== "string"));
    const set = (list: NspCamera[]) => this.emit({ ...rest, cameras: list.map((c) => { const { triggers, ...o } = c; return triggers?.length ? c : o; }) } as NspCameraConfig);
    return html`<h4>Cameras</h4>${rowList(this, cams, custom ? CAMERA : [...CAMERA, CAMERA_TRIGGERS], set, "Add camera", { entity: "" })}
      <h4>Card</h4>${this.form({ layout: "large", fit: "cover", auto_focus: true, ...rest }, this.schema(), (v) => this.emit({ ...v, cameras: cams }))}`;
  }
}

export class NspFlightsCardEditor extends NspEditor<NspFlightsConfig> {
  protected override labels = { entity: "Receiver's sensor", name: "Heading (optional)", distance: "Distances in", graph: "Last 24 hours", show: "Figures, in this order", services: "Uptime Kuma monitors to list along the bottom (optional)", receiver_name: "Receiver's name beside its tick (default Ultrafeeder)", tap_action: "Tap the card" };
  protected schema(): Field[] {
    return [entity("sensor"), NAME, { type: "grid", name: "", schema: [{ name: "graph", selector: { boolean: {} } }, { name: "distance", selector: { select: { mode: "dropdown", options: [{ value: "mi", label: "Miles" }, { value: "km", label: "Kilometres" }, { value: "nm", label: "Nautical miles" }] } } }] },
      { name: "show", selector: { select: { multiple: true, reorder: true, mode: "dropdown", options: Object.entries(EXTRAS).map(([value, label]) => ({ value, label })) } } }, { name: "receiver_name", selector: { text: {} } }, { name: "services", selector: { text: { multiple: true } } }, { name: "tap_action", selector: { ui_action: {} } }];
  }
  override render() { return this.hass && this._config ? this.form({ distance: "mi", graph: true, show: DEFAULT_STATS, ...this._config }, this.schema(), (v) => this.emit(v)) : html``; }
}

export class NspUsageCardEditor extends NspEditor<NspUsageConfig> {
  protected override labels = { name: "Heading (default Gas use)", entity: "Meter (empty: HomeLab’s gas meter, or the gas in your Energy dashboard)", cost: "Its cost (empty: as the Energy dashboard has it)", standing: "Include the standing charge (HomeLab’s gas meter)", days: "Days shown", unit: "Start in", colour: "Colour" };
  protected schema(): Field[] {
    const pick = (name: string): Field => ({ name, selector: { entity: { domain: "sensor" } } });
    return [NAME, pick("entity"), pick("cost"), { name: "standing", selector: { boolean: {} } }, { type: "grid", name: "", schema: [{ name: "days", selector: { number: { min: 3, max: 31, mode: "box" } } }, { name: "unit", selector: { select: { mode: "dropdown", options: [{ value: "use", label: "Units" }, { value: "cost", label: "Money" }] } } },
      { name: "colour", selector: { select: { mode: "dropdown", custom_value: true, options: Object.keys(COLOURS).map((value) => ({ value, label: value[0].toUpperCase() + value.slice(1) })) } } }] }];
  }
  override render() { return this.hass && this._config ? this.form({ standing: true, days: 7, unit: "use", colour: "blue", ...this._config }, this.schema(), (v) => this.emit(v)) : html``; }
}

export class NspTailwindCardEditor extends NspEditor<NspTailwindConfig> {
  protected override labels = { name: "Heading (optional)", device: "Tailwind server (only if you have more than one)", boards: "Boards to show, by name (empty: all)", server: "Server version and uptime behind the ticks", tap_action: "Tap a board" };
  protected schema(): Field[] {
    return [NAME, { name: "boards", selector: { text: { multiple: true } } }, { name: "server", selector: { boolean: {} } }, { name: "device", selector: { device: { integration: "homelab" } } }, { name: "tap_action", selector: { ui_action: {} } }];
  }
  override render() { return this.hass && this._config ? this.form({ server: true, ...this._config }, this.schema(), (v) => this.emit(v)) : html``; }
}

const SECTIONS: Field = { name: "sections", selector: { object: {} } };
const SECTIONS_LABEL = "Sections, each with a route and services (empty: every monitor in Uptime Kuma)";

export class HaloServicesCardEditor extends NspEditor<ServicesConfig> {
  protected override labels = { name: "Heading (optional)", sections: SECTIONS_LABEL };
  protected schema(): Field[] { return [NAME, SECTIONS]; }
}

export class NspServicesCardEditor extends NspEditor<NspServicesConfig> {
  protected override labels = { name: "Heading (optional)", count: "Services to list, anything down first", routes: "Show the routes", favourites: "List these when nothing is down", sections: SECTIONS_LABEL, tap_action: "Tap a service" };
  protected schema(): Field[] {
    const names = [...new Set((this._config!.sections ?? []).flatMap((s) => s?.services ?? []).map((s) => (typeof s === "string" ? s : s?.name)).filter(Boolean))];
    return [NAME, { type: "grid", name: "", schema: [{ name: "count", selector: { number: { min: 0, max: 10, mode: "box" } } }, { name: "routes", selector: { boolean: {} } }] },
      { name: "favourites", selector: { select: { multiple: true, reorder: true, custom_value: true, mode: "dropdown", options: names } } }, SECTIONS, { name: "tap_action", selector: { ui_action: {} } }];
  }
  override render() { return this.hass && this._config ? this.form({ count: 4, routes: true, ...this._config }, this.schema(), (v) => this.emit(v)) : html``; }
}

const ENTITY_SECONDARY: Field[] = [
  { name: "entity", required: true, selector: { entity: {} } },
  { type: "grid", name: "", schema: [{ name: "name", selector: { text: {} } }, { name: "attribute", selector: { text: {} } }] },
];

const ENTITY_MARKER: Field[] = [
  { type: "grid", name: "", schema: [{ name: "entity", selector: { entity: {} } }, { name: "value", selector: { number: { mode: "box", step: "any" } } }] },
  { type: "grid", name: "", schema: [{ name: "name", selector: { text: {} } }, { name: "colour", selector: { text: {} } },
    { name: "zone", selector: { select: { mode: "dropdown", options: [{ value: "", label: "No zone" }, { value: "below", label: "Hatch below" }, { value: "above", label: "Hatch above" }] } } }] },
];

export class NspEntityCardEditor extends NspEditor<NspEntityConfig> {
  static override styles = [LIST_CSS, css`h4 { margin: 20px 0 0; font-weight: 500; }`];
  protected override labels: Record<string, string> = {
    entity: "Entity", attribute: "Attribute instead of the state (optional)", name: "Name (optional)", icon: "Icon (optional)",
    layout: "Layout", colour: "Colour (orange, teal, blue… or any CSS colour)", unit: "Unit (optional)", decimals: "Decimals",
    bar: "Progress bar", min: "Min (bar and graph)", max: "Max (bar and graph)", target: "Target tick on the bar (optional)",
    graph: "History graph (tile and half layouts)", graph_hours: "Graph hours", colour_rules: "Colour rules, e.g. - { above: 800, colour: orange }",
    tap_action: "Tap (default more-info)", hold_action: "Hold", double_tap_action: "Double tap",
  };
  protected schema(): Field[] {
    return [{ name: "entity", required: true, selector: { entity: {} } }, { name: "attribute", selector: { text: {} } },
      { type: "grid", name: "", schema: [NAME, { name: "icon", selector: { icon: {} } }] },
      { type: "grid", name: "", schema: [
        { name: "layout", selector: { select: { mode: "dropdown", options: [{ value: "row", label: "Row (one slot)" }, { value: "tile", label: "Tile (two slots, room for a graph)" }, { value: "half", label: "Half (one slot, half width)" }] } } },
        { name: "colour", selector: { text: {} } }] },
      { type: "grid", name: "", schema: [{ name: "unit", selector: { text: {} } }, { name: "decimals", selector: { number: { min: 0, max: 4, mode: "box" } } }] },
      { type: "grid", name: "", schema: [
        { name: "bar", selector: { select: { mode: "dropdown", options: [{ value: "", label: "None" }, { value: "line", label: "Line" }, { value: "segments", label: "Segments" }, { value: "dot", label: "Dot on a scale" }] } } },
        { name: "target", selector: { number: { mode: "box", step: "any" } } }] },
      { type: "grid", name: "", schema: [{ name: "min", selector: { number: { mode: "box", step: "any" } } }, { name: "max", selector: { number: { mode: "box", step: "any" } } }] },
      { type: "grid", name: "", schema: [{ name: "graph", selector: { boolean: {} } }, { name: "graph_hours", selector: { number: { min: 1, max: 168, mode: "box" } } }] },
      { name: "colour_rules", selector: { object: {} } },
      { name: "tap_action", selector: { ui_action: {} } }, { name: "hold_action", selector: { ui_action: {} } }];
  }
  override render() {
    if (!this.hass || !this._config) return html``;
    const cfg = this._config, list = (cfg.secondary ?? []).map((x) => (typeof x === "string" ? { entity: x } : x));
    return html`${this.form(cfg, this.schema(), (v) => this.emit(clean({ ...cfg, ...v, bar: v.bar || undefined } as NspEntityConfig)))}
      <h4>Secondary readings (up to three; one on a half tile)</h4>
      ${rowList(this, list, ENTITY_SECONDARY, (rows) => this.emit(clean({ ...cfg, secondary: rows.length ? rows.map(clean) : undefined })), "Add reading", {} as NspSecondary,
        { entity: "Entity", name: "Name (optional)", attribute: "Attribute (optional)" })}
      <h4>Markers on the bar (optional)</h4>
      ${rowList(this, cfg.markers ?? [], ENTITY_MARKER, (rows) => this.emit(clean({ ...cfg, markers: rows.length ? rows.map((r) => clean({ ...r, zone: r.zone || undefined })) : undefined })), "Add marker", {} as NspMarker,
        { entity: "Entity (or a fixed value)", value: "Fixed value", name: "Name (optional)", colour: "Colour (default grey)", zone: "Zone" })}`;
  }
}

export class NspWeatherCardEditor extends NspEditor<NspWeatherConfig> {
  protected override labels = {
    name: "Heading (optional)", wind_direction: "Wind direction (degrees or text such as SW)", wind_speed: "Wind speed", wind_gust: "Wind gust",
    rain_today: "Rain today", rain_rate: "Rain rate now", temperature: "Temperature", humidity: "Humidity", pressure: "Pressure",
    pressure_trend: "Pressure trend (optional: text, or a change such as +0.4)", temperature_high: "High today (optional)", temperature_low: "Low today (optional)",
    wifi: "Station's Wi-Fi signal (optional)", uptime: "Station's uptime (optional)", last_reading: "Time of its last reading (optional)", version: "Station's version (optional)",
  };
  protected schema(): Field[] {
    const e = (name: string): Field => ({ name, selector: { entity: {} } });
    return [NAME, { type: "grid", name: "", schema: [e("wind_direction"), e("wind_speed")] }, { type: "grid", name: "", schema: [e("wind_gust"), e("rain_today")] },
      { type: "grid", name: "", schema: [e("rain_rate"), e("temperature")] }, { type: "grid", name: "", schema: [e("humidity"), e("pressure")] }, e("pressure_trend"),
      { type: "grid", name: "", schema: [e("temperature_high"), e("temperature_low")] }, { type: "grid", name: "", schema: [e("uptime"), e("wifi")] }, { type: "grid", name: "", schema: [e("last_reading"), e("version")] }];
  }
}

export class NspThermostatCardEditor extends NspEditor<NspThermostatConfig> {
  static override styles = [LIST_CSS, css`h4 { margin: 20px 0 0; font-weight: 500; }`];
  protected override labels: Record<string, string> = {
    entity: "Thermostat", name: "Name (optional)", ticks: "Temperature ticks along the bottom, one to each half degree",
    mode: "Or toggle a thermostat mode with off", preset: "Or toggle a thermostat preset", icon: "Icon (built-in or mdi:…)", colour: "Colour when on (optional)",
    tap_action: "Tap (default: toggle)", hold_action: "Hold (default more-info)",
  };
  protected schema() { return [entity("climate"), NAME, { name: "ticks", selector: { boolean: {} } }]; }
  override render() {
    if (!this.hass || !this._config) return html``;
    const cfg = this._config, bLabels = { ...this.labels, entity: "Entity (empty: the thermostat)", name: "Label (optional)" };
    return html`${this.form(cfg, this.schema(), (v) => this.emit({ ...cfg, ...v }))}
      <h4>Buttons underneath (optional)</h4>
      ${rowList(this, cfg.buttons ?? [], THERMO_BUTTON, (buttons) => this.emit(clean({ ...cfg, buttons: buttons.length ? buttons.map(clean) : undefined })), "Add button", {} as NspThermoButton, bLabels)}`;
  }
}

/** Drops empty options, so the YAML stays short. */
const clean = <T extends object,>(r: T): T => Object.fromEntries(Object.entries(r).filter(([, v]) => v !== undefined && v !== "")) as T;
