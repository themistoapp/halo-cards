import { css, html } from "lit";
import { state } from "lit/decorators.js";
import type { HomeAssistant } from "../../shared/types";
import { buildScenes, runService, watchedScenes, type SceneButton } from "../scenes/logic";
import { LIT_MS, NspCard, nspStyles } from "./base";
import type { NspLightPresetsConfig } from "./logic";

export class NspLightPresetsCard extends NspCard<NspLightPresetsConfig> {
  static override styles = [nspStyles, css`
    .row { flex: 1; display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); }
    button { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 9px; color: var(--quiet); font-weight: 500; }
    .on { color: var(--ink); }
    ha-icon { --mdc-icon-size: 34px; width: 34px; height: 34px; }
    .nm { max-width: 100%; box-sizing: border-box; padding: 0 4px; font-size: 15px; }
    @container card (max-width: 199px) { .nm { display: none; } }
  `];

  static getConfigElement() { return document.createElement("nsp-light-presets-card-editor"); }
  static getStubConfig(hass?: HomeAssistant): Partial<NspLightPresetsConfig> {
    return { scenes: Object.keys(hass?.states ?? {}).filter((e) => e.startsWith("scene.")).slice(0, 4).map((entity) => ({ entity })) };
  }

  @state() private _tapped?: string;
  private _timer?: number;

  override setConfig(config: NspLightPresetsConfig) {
    if (!Array.isArray(config?.scenes)) throw new Error("Add at least one scene (scenes)");
    super.setConfig(config);
  }
  protected watched() { const c = this._config!; return watchedScenes({ type: c.type, scenes: c.scenes }); }
  override disconnectedCallback() { super.disconnectedCallback(); clearTimeout(this._timer); this._tapped = undefined; }

  private _run(b: SceneButton) {
    const [d, s] = runService(b.domain);
    this._hass!.callService(d, s, { entity_id: b.entity });
    this._tapped = b.entity;
    clearTimeout(this._timer);
    this._timer = window.setTimeout(() => { this._tapped = undefined; }, LIT_MS);
  }

  override render() {
    const hass = this._hass!, cfg = this._config!, list = buildScenes(hass, { type: cfg.type, scenes: cfg.scenes });
    if (!list.length) return html`<ha-card><div class="empty">Add a scene in the card's settings</div></ha-card>`;
    const on = this._tapped;
    return html`<ha-card><div class="row">${list.map((b) => html`
      <button aria-label=${b.name} class=${on === b.entity ? "on" : ""} aria-pressed=${on === b.entity ? "true" : "false"} ?disabled=${!b.available} @click=${() => this._run(b)}>
        <ha-icon .icon=${b.icon}></ha-icon><span class="nm cut">${b.name}</span></button>`)}</div></ha-card>`;
  }
}
