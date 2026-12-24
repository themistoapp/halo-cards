import { css, html, svg } from "lit";
import { state } from "lit/decorators.js";
import { actionFor, gestures, runAction } from "../../shared/actions";
import type { HomeAssistant } from "../../shared/types";
import { VERSION } from "../../version";
import { NspCard, nspStyles } from "./base";
import { updateView, type HaloUpdateConfig, type UpdateView } from "./logic";

const ICONS = {
  ok: svg`<circle cx="12" cy="12" r="8.5"/><path d="M8.3 12.3l2.5 2.4 4.9-5"/>`,
  get: svg`<path d="M12 4.5v10M7.8 10.5L12 14.7l4.2-4.2M5 19.5h14"/>`,
  reload: svg`<path d="M19 12a7 7 0 1 1-2.05-4.95M19 4.8v3.4h-3.4"/>`,
  none: svg`<circle cx="12" cy="12" r="8.5"/><path d="M12 8v4.5M12 16h0"/>`,
};

/** Halo Cards' own version, from the HACS update entity: check, install, then reload the screens still running the old bundle. */
export class HaloUpdateCard extends NspCard<HaloUpdateConfig> {
  static override styles = [nspStyles, css`
    ha-card { flex-direction: row; align-items: center; gap: 16px; padding: 0 18px 0 20px; }
    .who { flex: 1; min-width: 0; display: flex; align-items: center; gap: 16px; height: 100%; text-align: left; }
    .txt { min-width: 0; display: flex; flex-direction: column; gap: 5px; }
    .nm { font-size: 17px; font-weight: 500; }
    .st { font-size: 14px; color: var(--quiet); transition: color .3s; }
    svg.ic { flex: none; width: 30px; height: 30px; fill: none; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; transition: stroke .3s; }
    .go { flex: none; height: 44px; padding: 0 18px; border-radius: 22px; font-size: 15px; font-weight: 500; background: #2b2b2d; white-space: nowrap; transition: background-color .3s, color .3s; }
    .go.hot { color: #0b0b0c; }
    .bar { position: absolute; left: 0; bottom: 0; height: 3px; background: #5ac8fa; transition: width .4s ease-out; }
    @media (prefers-reduced-motion: reduce) { .st, svg.ic, .go, .bar { transition: none; } }
  `];

  static getConfigElement() { return document.createElement("halo-update-card-editor"); }
  static getStubConfig() { return {}; }

  /** "Checking…" for a few seconds after Check, since HACS says nothing until it has looked. */
  @state() private _checking = false;
  private _timer?: number;
  private _hold = gestures((g) => { if (g === "hold") this._more(); }, () => false);

  private get _entity() { return updateView(this._hass!, this._config!, VERSION).entity; }
  protected watched(hass: HomeAssistant) { const e = updateView(hass, this._config!, VERSION).entity; return e ? [e] : []; }
  override disconnectedCallback() { super.disconnectedCallback(); clearTimeout(this._timer); }

  private _more() {
    const e = this._entity;
    if (e) runAction(this, this._hass!, actionFor(this._config!, "hold", "more-info"), e);
  }

  private _go(v: UpdateView) {
    const hass = this._hass!;
    if (v.kind === "reload") { location.reload(); return; }
    if (!v.entity) return;
    if (v.kind === "update") { hass.callService("update", "install", { entity_id: v.entity }); return; }
    if (v.kind === "current") {
      hass.callService("homeassistant", "update_entity", { entity_id: v.entity });
      this._checking = true;
      clearTimeout(this._timer);
      this._timer = window.setTimeout(() => { this._checking = false; }, 5000);
    }
  }

  private _all() { this._hass!.callService("browser_mod", "refresh", {}); }

  override render() {
    const hass = this._hass!, v = updateView(hass, this._config!, VERSION);
    const status = this._checking && v.kind === "current" ? "Checking GitHub…" : v.status;
    const browserMod = !!(hass as unknown as { services?: Record<string, Record<string, unknown>> }).services?.browser_mod?.refresh;
    return html`<ha-card>
      <button class="who" aria-label=${`${this._config!.name ?? "Halo Cards"}, ${status}`}
        @pointerdown=${this._hold.down} @pointermove=${this._hold.move} @pointerup=${this._hold.up} @pointercancel=${this._hold.cancel} @pointerleave=${this._hold.cancel} @contextmenu=${(e: Event) => e.preventDefault()}>
        <svg class="ic" viewBox="0 0 24 24" style=${`stroke:${v.colour}`} aria-hidden="true">${ICONS[v.icon]}</svg>
        <span class="txt"><span class="nm cut">${this._config!.name ?? "Halo Cards"}</span><span class="st cut" style=${`color:${v.kind === "current" ? "var(--quiet)" : v.colour}`}>${status}</span></span>
      </button>
      ${v.kind === "reload" && browserMod ? html`<button class="go" @click=${() => this._all()}>All screens</button>` : ""}
      ${v.button ? html`<button class="go ${v.kind === "current" ? "" : "hot"}" style=${v.kind === "current" ? "" : `background:${v.colour}`} ?disabled=${this._checking && v.kind === "current"} @click=${() => this._go(v)}>${v.button}</button>` : ""}
      ${v.kind === "installing" ? html`<div class="bar" style=${`width:${v.progress ?? 100}%;opacity:${v.progress == null ? .5 : 1}`}></div>` : ""}
    </ha-card>`;
  }
}
