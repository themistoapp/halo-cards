import { css, html, svg } from "lit";
import { state } from "lit/decorators.js";
import { actionFor, gestures, runAction } from "../../shared/actions";
import type { HassEntity, HomeAssistant } from "../../shared/types";
import { VERSION } from "../../version";
import { NspCard, nspStyles } from "./base";
import { needsRestart, updateView, type HaloUpdateConfig, type RepairIssue, type UpdateView } from "./logic";

const ICONS = {
  ok: svg`<circle cx="12" cy="12" r="8.5"/><path d="M8.3 12.3l2.5 2.4 4.9-5"/>`,
  get: svg`<path d="M12 4.5v10M7.8 10.5L12 14.7l4.2-4.2M5 19.5h14"/>`,
  reload: svg`<path d="M19 12a7 7 0 1 1-2.05-4.95M19 4.8v3.4h-3.4"/>`,
  power: svg`<path d="M12 4v7"/><path d="M7.4 7.2a7 7 0 1 0 9.2 0"/>`,
  none: svg`<circle cx="12" cy="12" r="8.5"/><path d="M12 8v4.5M12 16h0"/>`,
};

/**
 * One update entity in one slot: Halo Cards by default, or any other (an integration from the Marketplace, an add-on, Home Assistant).
 * Check asks for news now, Update installs, then Reload (Halo Cards, on a screen still running the old bundle) or
 * Restart (an integration the Marketplace says needs it) finishes the job.
 */
export class HaloUpdateCard extends NspCard<HaloUpdateConfig> {
  static override styles = [nspStyles, css`
    ha-card { flex-direction: row; align-items: center; gap: 12px; padding: 0 18px 0 20px; }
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

  /** "Checking…" for a few seconds after Check, since nothing changes until the source has been looked at. */
  @state() private _checking = false;
  /** Restart was tapped once: it waits for a second tap before restarting Home Assistant. */
  @state() private _confirm = false;
  @state() private _restart = false;
  /** Why the last Check failed, shown until the next one. */
  @state() private _error?: string;
  /** The Marketplace repository behind the entity (its registry unique id), which a real refresh needs. */
  private _repo?: { entity: string; id?: string };
  private _timer?: number;
  private _confirmTimer?: number;
  private _seen?: HassEntity;
  private _hold = gestures((g) => { if (g === "hold") this._more(); }, () => false);

  private _view(hass = this._hass!) { return updateView(hass, this._config!, VERSION, this._restart); }
  protected watched(hass: HomeAssistant) { const e = updateView(hass, this._config!, VERSION).entity; return e ? [e] : []; }
  override disconnectedCallback() { super.disconnectedCallback(); clearTimeout(this._timer); clearTimeout(this._confirmTimer); this._seen = undefined; }

  override willUpdate() {
    // The restart notice lives in Home Assistant's repairs, so look again whenever the update itself changes.
    const v = this._view(), s = v.entity ? this._hass!.states[v.entity] : undefined;
    if (s && s !== this._seen) { this._seen = s; void this._loadRepairs(v.entity); }
  }

  /** The repository id, from the entity registry: only Marketplace update entities have one. */
  private async _repoId(entity: string): Promise<string | undefined> {
    if (this._repo?.entity === entity) return this._repo.id;
    let id: string | undefined;
    try {
      const r = await this._hass!.callWS<{ platform?: string; unique_id?: string }>({ type: "config/entity_registry/get", entity_id: entity });
      if (r?.platform === "marketplace" && r.unique_id) id = String(r.unique_id);
    } catch { /* not registered, or not allowed: fall back to the generic update */ }
    this._repo = { entity, id };
    return id;
  }

  private async _loadRepairs(entity?: string) {
    try {
      const repo = entity ? await this._repoId(entity) : undefined;
      const r = await this._hass!.callWS<{ issues?: RepairIssue[] }>({ type: "repairs/list_issues" });
      this._restart = needsRestart(r?.issues ?? [], this._hass!, entity, repo);
    } catch { this._restart = false; }
  }

  /**
   * Look for a new version now. The Marketplace's update entities ignore Home Assistant's generic update action, so for
   * them this asks the Marketplace to fetch the repository from GitHub, as its own "Update information" does.
   */
  private async _check(entity: string) {
    this._checking = true;
    this._error = undefined;
    clearTimeout(this._timer);
    const hass = this._hass!, repo = await this._repoId(entity);
    try {
      if (repo) await hass.callWS({ type: "marketplace/repository/refresh", repository: repo });
      else {
        await hass.callService("homeassistant", "update_entity", { entity_id: entity });
        await new Promise((r) => { this._timer = window.setTimeout(r, 4000); });
      }
    } catch (e) {
      const m = (e as { code?: string; message?: string })?.code === "unauthorized" ? "only an admin can check" : (e as { message?: string })?.message;
      this._error = `Couldn't check${m ? `: ${m}` : ""}`;
    }
    this._checking = false;
    void this._loadRepairs(entity);
  }

  private _more() {
    const e = this._view().entity;
    if (e) runAction(this, this._hass!, actionFor(this._config!, "hold", "more-info"), e);
  }

  private _go(v: UpdateView) {
    const hass = this._hass!;
    if (v.kind === "reload") { location.reload(); return; }
    if (!v.entity) return;
    if (v.kind === "update") { hass.callService("update", "install", { entity_id: v.entity }); return; }
    if (v.kind === "restart") {
      if (!this._confirm) {
        this._confirm = true;
        clearTimeout(this._confirmTimer);
        this._confirmTimer = window.setTimeout(() => { this._confirm = false; }, 8000);
        return;
      }
      this._confirm = false;
      hass.callService("homeassistant", "restart", {});
      return;
    }
    if (v.kind === "current") void this._check(v.entity);
  }

  private _all() { this._hass!.callService("browser_mod", "refresh", {}); }

  override render() {
    const hass = this._hass!, v = this._view(), confirming = this._confirm && v.kind === "restart";
    const status = confirming ? "Restart now?" : this._checking && v.kind === "current" ? "Checking…" : this._error && v.kind === "current" ? this._error : v.status;
    const browserMod = !!(hass as unknown as { services?: Record<string, Record<string, unknown>> }).services?.browser_mod?.refresh;
    const quiet = v.kind === "current" || v.kind === "missing";
    return html`<ha-card>
      <button class="who" aria-label=${`${v.name}, ${status}`}
        @pointerdown=${this._hold.down} @pointermove=${this._hold.move} @pointerup=${this._hold.up} @pointercancel=${this._hold.cancel} @pointerleave=${this._hold.cancel} @contextmenu=${(e: Event) => e.preventDefault()}>
        <svg class="ic" viewBox="0 0 24 24" style=${`stroke:${v.colour}`} aria-hidden="true">${ICONS[v.icon]}</svg>
        <span class="txt"><span class="nm cut">${v.name}</span><span class="st cut" style=${`color:${quiet ? "var(--quiet)" : v.colour}`}>${status}</span></span>
      </button>
      ${v.kind === "reload" && browserMod ? html`<button class="go" @click=${() => this._all()}>All screens</button>` : ""}
      ${confirming ? html`<button class="go" @click=${() => { this._confirm = false; }}>Cancel</button>` : ""}
      ${v.button ? html`<button class="go ${quiet ? "" : "hot"}" style=${quiet ? "" : `background:${v.colour}`} ?disabled=${this._checking && v.kind === "current"} @click=${() => this._go(v)}>${v.button}</button>` : ""}
      ${v.kind === "installing" ? html`<div class="bar" style=${`width:${v.progress ?? 100}%;opacity:${v.progress == null ? .5 : 1}`}></div>` : ""}
    </ha-card>`;
  }
}
