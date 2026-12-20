import { LitElement, css, html } from "lit";
import { state } from "lit/decorators.js";
import type { HomeAssistant } from "../../shared/types";
import { favouritesOf } from "../media/logic";
import { allRowsOf, type SceneRow } from "../scenes/logic";
import type { NspLightPresetsConfig, NspMediaPresetsConfig } from "./logic";

type Field = { name: string; required?: boolean; selector?: unknown; type?: string; schema?: Field[] };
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
  protected form(data: unknown, schema: Field[], changed: (v: any) => void) {
    return html`<ha-form .hass=${this.hass} .data=${data} .schema=${schema} .computeLabel=${(s: Field) => this.labels[s.name] ?? s.name}
      @value-changed=${(e: CustomEvent) => { e.stopPropagation(); changed(e.detail.value); }}></ha-form>`;
  }
  protected abstract schema(): Field[];
  override render() { return this.hass && this._config ? this.form(this._config, this.schema(), (v) => this.emit(v)) : html``; }
}

export class NspMediaCardEditor extends NspEditor<{ type: string }> {
  protected override labels = { entity: "Media player", name: "Player name (optional)" };
  protected schema() { return [entity("media_player"), NAME]; }
}

export class NspThermostatCardEditor extends NspEditor<{ type: string }> {
  protected override labels = { entity: "Thermostat", name: "Name (optional)" };
  protected schema() { return [entity("climate"), NAME]; }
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

export class NspLightPresetsCardEditor extends NspEditor<NspLightPresetsConfig> {
  static override styles = css`
    .row { margin-top: 12px; padding: 12px; border: 1px solid var(--divider-color); border-radius: 12px; }
    .bar { display: flex; justify-content: flex-end; gap: 4px; margin-top: 4px; }
    button { font: inherit; cursor: pointer; border: 0; border-radius: 8px; padding: 6px 10px; background: var(--secondary-background-color); color: var(--primary-text-color); }
    button:disabled { opacity: .4; cursor: default; }
    .add { margin-top: 12px; background: var(--primary-color); color: var(--text-primary-color, #fff); }
  `;
  protected override labels = { entity: "Scene, script or button", name: "Name", icon: "Icon" };
  protected schema(): Field[] { return ROW; }
  private _set(scenes: SceneRow[]) { this.emit({ ...this._config!, scenes }); }
  override render() {
    if (!this.hass || !this._config) return html``;
    const rows = allRowsOf({ type: "", scenes: this._config.scenes });
    const swap = (i: number, j: number) => { const n = [...rows]; [n[i], n[j]] = [n[j], n[i]]; this._set(n); };
    return html`${rows.map((r, i) => html`<div class="row">${this.form(r, this.schema(), (v) => this._set(rows.map((x, j) => (j === i ? v : x))))}
        <div class="bar"><button ?disabled=${i === 0} @click=${() => swap(i, i - 1)}>Up</button><button ?disabled=${i === rows.length - 1} @click=${() => swap(i, i + 1)}>Down</button>
          <button @click=${() => this._set(rows.filter((_, j) => j !== i))}>Remove</button></div></div>`)}
      <button class="add" @click=${() => this._set([...rows, { entity: "" }])}>Add preset</button>`;
  }
}
