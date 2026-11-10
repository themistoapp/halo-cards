import { LitElement, html } from "lit";
import { state } from "lit/decorators.js";
import type { HomeAssistant } from "../../shared/types";
import type { HaloSingleLightConfig } from "./logic";

const SCHEMA = [
  { name: "entity", required: true, selector: { entity: { domain: "light" } } },
  { name: "name", selector: { text: {} } },
  { type: "grid", name: "", schema: [
    { name: "fitting", selector: { select: { mode: "dropdown", options: [
      { value: "none", label: "None (icon)" }, { value: "downlight", label: "Downlight" }, { value: "pendant", label: "Pendant" },
      { value: "lantern", label: "Wall lantern" }, { value: "path", label: "Path light" }, { value: "bar", label: "Floor light bar" },
      { value: "bloom", label: "Table lamp (Bloom)" }, { value: "gem", label: "Hanging gem bulb" }, { value: "chandelier", label: "Chandelier" },
      { value: "fairy", label: "Fairy lights" }, { value: "string", label: "String lights" } ] } } },
    { name: "icon", selector: { icon: {} } },
  ] },
  { name: "layout", selector: { select: { mode: "dropdown", options: [
    { value: "auto", label: "Automatic (by width)" }, { value: "compact", label: "Bar (12 × 2)" }, { value: "mini", label: "Mini (6 × 2, icon and name)" } ] } } },
  { type: "grid", name: "", schema: [{ name: "colour", selector: { text: {} } }, { name: "shadow", selector: { boolean: {} } }] },
];
const LABELS: Record<string, string> = {
  entity: "Light", name: "Name", fitting: "Light type", icon: "Icon", layout: "Layout", colour: "Colour for white lights", shadow: "Drop shadow",
};
const HELPERS: Record<string, string> = {
  fitting: "A picture of the fitting, lit in the light's colour. None shows the icon instead.",
  icon: "Any mdi icon, shown when there's no picture. Leave empty for a bulb.",
  layout: "Automatic: Mini under 240px wide, else the bar.",
  colour: "Glow for lights that don't report a colour, e.g. #ffe3bd (the default warm white).",
};
const DEFAULTS: Partial<HaloSingleLightConfig> = { fitting: "none", layout: "auto", shadow: true };
/** Keys the card no longer reads: the editor drops them on the next save. */
const RETIRED = ["presets"];

/** Drops values that are the same as the defaults (and retired keys), so the YAML stays short. A "full" layout becomes automatic. */
export function cleanSingleLight(v: Record<string, unknown>): HaloSingleLightConfig {
  const out: Record<string, unknown> = {};
  for (const [k, x] of Object.entries(v)) {
    if (x === "" || x === undefined || x === null || RETIRED.includes(k)) continue;
    if (k === "layout" && x === "full") continue;
    if (k !== "type" && DEFAULTS[k as keyof HaloSingleLightConfig] === x) continue;
    out[k] = x;
  }
  return out as unknown as HaloSingleLightConfig;
}

export class HaloSingleLightCardEditor extends LitElement {
  @state() private _config?: HaloSingleLightConfig;
  hass?: HomeAssistant;
  setConfig(config: HaloSingleLightConfig) { this._config = config; }

  override render() {
    if (!this.hass || !this._config) return html``;
    const data = { ...DEFAULTS, ...this._config, layout: this._config.layout === "full" ? "auto" : this._config.layout ?? "auto" };
    return html`<ha-form .hass=${this.hass} .data=${data} .schema=${SCHEMA}
      .computeLabel=${(s: { name: string }) => LABELS[s.name] ?? s.name} .computeHelper=${(s: { name: string }) => HELPERS[s.name]}
      @value-changed=${(e: CustomEvent) => {
        const config = cleanSingleLight(e.detail.value as Record<string, unknown>);
        this._config = config;
        this.dispatchEvent(new CustomEvent("config-changed", { detail: { config }, bubbles: true, composed: true }));
      }}></ha-form>`;
  }
}
