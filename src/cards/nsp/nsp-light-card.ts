import { css, html, nothing } from "lit";
import { state } from "lit/decorators.js";
import type { HomeAssistant } from "../../shared/types";
import { clamp, fireMoreInfo } from "../../shared/util";
import { NspCard, firstOf, nspStyles } from "./base";
import { lightIcon } from "./light-icons";
import { isRoom, lightRowsOf, lightTile, type NspLightConfig, type NspLightTile } from "./logic";

/**
 * L2: a light as a 224 x 104 tile (6 columns), or a room of them two to a row under a heading with "All off".
 * Tap switches, sliding sideways dims, holding opens more-info. When a light turns on its light lines draw in.
 */
export class NspLightCard extends NspCard<NspLightConfig> {
  static override styles = [nspStyles, css`
    ha-card.room { min-height: 0; background: none; }
    .head { display: flex; align-items: center; gap: 10px; height: 44px; padding: 0 2px 0 4px; }
    .head .nm { flex: 1; min-width: 0; font-size: 19px; font-weight: 500; }
    .head .nm span { margin-left: 8px; font-size: 15px; font-weight: 400; color: var(--quiet); }
    .off { flex: none; height: 36px; padding: 0 16px; border-radius: 18px; background: #2b2b2d; font-size: 14px; color: #d4d4d6; }
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(176px, 1fr)); gap: 8px; }
    .tile { position: relative; display: flex; flex-direction: column; justify-content: space-between; box-sizing: border-box; height: 100%; min-height: 104px;
      padding: 16px 18px 20px; border-radius: 8px; overflow: hidden; background: var(--card); color: var(--quiet); cursor: pointer; touch-action: pan-y;
      transition: background-color .15s; -webkit-tap-highlight-color: transparent; }
    .room .tile { height: 104px; }
    .tile:active, .tile.drag { background: #262628; }
    .tile:focus-visible { outline: 2px solid var(--ink); outline-offset: -2px; }
    .tile.na { cursor: default; opacity: .4; }
    .tile.lit { color: var(--glow); }
    .top { display: flex; justify-content: space-between; align-items: flex-start; }
    .lvl { font-size: 15px; color: var(--soft); font-variant-numeric: tabular-nums; }
    .name { font-size: 16px; font-weight: 500; color: var(--ink); }
    .tile:not(.lit) .name { color: var(--soft); }
    svg, ha-icon { transition: color .3s ease-out; }
    ha-icon { --mdc-icon-size: 30px; width: 30px; height: 30px; }
    .ray { stroke-dasharray: 1; stroke-dashoffset: 1; transition: stroke-dashoffset .35s ease-out .08s; }
    .lit .ray { stroke-dashoffset: 0; }
    .bar { position: absolute; left: 0; right: 0; bottom: 0; height: 3px; background: #2b2b2d; }
    .bar i { display: block; height: 3px; background: var(--glow); transition: width .3s ease-out; }
    .drag .bar i { transition: none; }
    @media (prefers-reduced-motion: reduce) { .ray, .bar i, svg, ha-icon, .tile { transition: none; } }
  `];

  static getConfigElement() { return document.createElement("nsp-light-card-editor"); }
  static getStubConfig(hass?: HomeAssistant): Partial<NspLightConfig> { return { entity: firstOf(hass, "light") ?? "light.example", fitting: "bulb" }; }

  /** Brightness being dragged to, per light, shown until Home Assistant catches up. */
  @state() private _pct: Record<string, number> = {};
  @state() private _dragging?: string;
  private _clear?: number;

  override setConfig(config: NspLightConfig) {
    if (!config?.entity && !Array.isArray(config?.lights)) throw new Error("Choose a light (entity), or list a room's lights (lights)");
    super.setConfig(config);
  }
  protected watched() { return lightRowsOf(this._config!).map((r) => r.entity); }
  override getCardSize() { return isRoom(this._config ?? { type: "" }) ? 1 + 2 * Math.ceil(lightRowsOf(this._config!).length / 2) : 2; }
  override getGridOptions() {
    return isRoom(this._config ?? { type: "" })
      ? { columns: 12, rows: "auto", min_columns: 6 }
      : { columns: 6, rows: "auto", min_columns: 3, min_rows: 2 };
  }
  override disconnectedCallback() { super.disconnectedCallback(); clearTimeout(this._clear); this._pct = {}; this._dragging = undefined; }

  private _call(service: string, entity_id: string | string[], data: Record<string, unknown> = {}) { this._hass!.callService("light", service, { entity_id, ...data }); }
  private _settle() { clearTimeout(this._clear); this._clear = window.setTimeout(() => { this._pct = {}; }, 1500); }
  private _set(id: string, pct: number) { this._pct = { ...this._pct, [id]: pct }; }

  /** Tap switches, hold opens more-info, sliding sideways dims (sent every 250 ms and on release). */
  private _down(e: PointerEvent, t: NspLightTile) {
    if (e.button !== 0 || !t.available) return;
    const el = e.currentTarget as HTMLElement, w = el.getBoundingClientRect().width || 1, x0 = e.clientX, y0 = e.clientY, b0 = t.on ? t.pct : 0;
    let dragging = false, held = false, last = 0, pct = b0;
    const timer = window.setTimeout(() => { held = true; fireMoreInfo(this, t.entity); }, 500);
    const move = (ev: PointerEvent) => {
      if (Math.hypot(ev.clientX - x0, ev.clientY - y0) > 8) clearTimeout(timer);
      if (!t.dimmable || held) return;
      if (!dragging && Math.abs(ev.clientX - x0) > 8 && Math.abs(ev.clientX - x0) > Math.abs(ev.clientY - y0)) {
        dragging = true; el.setPointerCapture?.(ev.pointerId); this._dragging = t.entity; clearTimeout(this._clear);
      }
      if (!dragging) return;
      pct = clamp(Math.round(b0 + ((ev.clientX - x0) / w) * 100), 1, 100);
      this._set(t.entity, pct);
      if (Date.now() - last > 250) { last = Date.now(); this._call("turn_on", t.entity, { brightness_pct: pct }); }
    };
    const up = () => {
      clearTimeout(timer);
      el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", cancel);
      if (dragging) { this._dragging = undefined; this._call("turn_on", t.entity, { brightness_pct: pct }); this._settle(); }
      else if (!held) this._call("toggle", t.entity);
    };
    const cancel = () => { held = true; up(); };
    el.addEventListener("pointermove", move); el.addEventListener("pointerup", up); el.addEventListener("pointercancel", cancel);
  }
  private _key(e: KeyboardEvent, t: NspLightTile) {
    if (!t.available) return;
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); this._call("toggle", t.entity); return; }
    const d = e.key === "ArrowRight" || e.key === "ArrowUp" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowDown" ? -1 : 0;
    if (!d || !t.dimmable) return;
    e.preventDefault();
    const pct = clamp((t.on ? t.pct : 0) + d * 10, 1, 100);
    this._set(t.entity, pct); this._call("turn_on", t.entity, { brightness_pct: pct }); this._settle();
  }

  /** What Home Assistant says, with a brightness being dragged laid over it. */
  private _shown(t: NspLightTile): NspLightTile {
    const p = this._pct[t.entity];
    return p === undefined || !t.available ? t : { ...t, on: true, pct: p, level: t.dimmable ? `${p}%` : "On" };
  }

  private _tile(raw: NspLightTile) {
    const t = this._shown(raw), lit = t.available && t.on;
    const cls = `tile${lit ? " lit" : ""}${t.available ? "" : " na"}${this._dragging === t.entity ? " drag" : ""}`;
    return html`<div class=${cls} style="--glow:${t.glow}" role="button" tabindex=${t.available ? 0 : -1} aria-pressed=${lit ? "true" : "false"} aria-label=${t.label}
      aria-disabled=${t.available ? "false" : "true"} @pointerdown=${(e: PointerEvent) => this._down(e, raw)} @keydown=${(e: KeyboardEvent) => this._key(e, raw)}
      @contextmenu=${(e: Event) => e.preventDefault()}>
      <div class="top">${t.icon ? html`<ha-icon .icon=${t.icon}></ha-icon>` : lightIcon(t.fitting, 30)}<span class="lvl">${t.level}</span></div>
      <div class="name cut">${t.name}</div>
      ${t.dimmable ? html`<div class="bar"><i style="width:${lit ? t.pct : 0}%"></i></div>` : nothing}
    </div>`;
  }

  override render() {
    const hass = this._hass!, cfg = this._config!;
    const tiles = lightRowsOf(cfg).map((r) => lightTile(hass, r, cfg.colour));
    if (!isRoom(cfg)) return html`<ha-card>${tiles[0] ? this._tile(tiles[0]) : nothing}</ha-card>`;
    if (!tiles.length) return html`<ha-card><div class="empty">Add a light in the card's settings</div></ha-card>`;
    const on = tiles.filter((t) => t.available && t.on);
    return html`<ha-card class="room">
      ${cfg.name ? html`<div class="head"><div class="nm cut">${cfg.name}<span>${on.length ? `${on.length} on` : "All off"}</span></div>
        ${on.length ? html`<button class="off" @click=${() => this._call("turn_off", on.map((t) => t.entity))}>All off</button>` : nothing}</div>` : nothing}
      <div class="grid">${tiles.map((t) => this._tile(t))}</div>
    </ha-card>`;
  }
}
