import { css, html, nothing } from "lit";
import { state } from "lit/decorators.js";
import { gestures, runAction, type ActionConfig, type Gesture } from "../../shared/actions";
import type { HomeAssistant } from "../../shared/types";
import { clamp } from "../../shared/util";
import { NspCard, firstOf, nameOf, nspStyles } from "./base";
import { LIGHT_ICON_CSS, glowStrength, lightIcon } from "./light-icons";
import { hasHeader, headerItemView, headerItems, isRoom, lightRowsOf, lightTile, partAction, type NspHeaderItemView, type NspLightConfig, type NspLightTile } from "./logic";

const PIN = "M9 4h6l-1 6 3 3H7l3-3zM12 13v7";
/** A dot with waves either side. The outer waves (past 35% of the path) only show while someone is there. */
const WAVES = "M8.5 8.5a5 5 0 0 0 0 7M15.5 8.5a5 5 0 0 1 0 7M5.5 5.5a9.2 9.2 0 0 0 0 13M18.5 5.5a9.2 9.2 0 0 1 0 13";

/**
 * L2: a light as a 224 x 104 tile (6 columns), or a room of them two to a row under a heading with "All off".
 * Tap switches, sliding sideways dims, holding opens more-info. When a light turns on its light lines draw in.
 */
export class NspLightCard extends NspCard<NspLightConfig> {
  static override styles = [nspStyles, LIGHT_ICON_CSS, css`
    ha-card.room { min-height: 0; background: none; }
    .head { display: flex; align-items: center; gap: 10px; height: 44px; padding: 0 2px 0 4px; }
    .area { gap: 4px; margin-bottom: 8px; }
    .area .nm { font-size: 21px; font-weight: 500; touch-action: manipulation; }
    .area:last-child { margin-bottom: 0; }
    .part { flex: none; display: flex; align-items: center; gap: 6px; height: 44px; padding: 0 6px; border-radius: 8px; font-size: 15px; color: #a1a1a6; font-variant-numeric: tabular-nums; transition: color .3s; }
    .part.now { color: var(--heat); }
    .part.low { color: var(--warn); }
    .part .wave { stroke-dasharray: 1; stroke-dashoffset: .65; transition: stroke-dashoffset .4s ease-out; }
    .part.now .wave { stroke-dashoffset: 0; }
    .part .cut { max-width: 120px; }
    .part ha-icon, .part ha-state-icon { --mdc-icon-size: 18px; width: 18px; height: 18px; display: inline-flex; }
    .pin { flex: none; width: 44px; height: 44px; border-radius: 22px; display: grid; place-items: center; color: #8f8f91; transition: background-color .25s, color .25s; }
    .pin.held { background: #3b2c1c; color: var(--heat); }
    .head .nm { flex: 1; min-width: 0; font-size: 21px; font-weight: 500; }
    .head .nm span { margin-left: 8px; font-size: 15px; font-weight: 400; color: var(--quiet); }
    /* A 36 px pill with a 44 px target. */
    .off { flex: none; height: 44px; padding: 0 12px; border: 4px solid transparent; border-radius: 22px; background: #2b2b2d padding-box; font-size: 15px; color: #d4d4d6; }
    .grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
    .tile { position: relative; display: flex; flex-direction: column; justify-content: space-between; box-sizing: border-box; height: 100%; min-height: 104px;
      padding: 16px var(--pad) 20px; border-radius: 8px; overflow: hidden; background: var(--card); color: var(--quiet); cursor: pointer; touch-action: pan-y;
      transition: background-color .15s; -webkit-tap-highlight-color: transparent; }
    .room .tile { height: 104px; }
    .tile:active, .tile.drag { background: #262628; }
    .tile:focus-visible { outline: var(--halo-focus, 0px) solid var(--ink); outline-offset: -2px; }
    .tile.na { cursor: default; opacity: .4; }
    .tile.lit { color: var(--glow); }
    .top { display: flex; justify-content: space-between; align-items: flex-start; }
    .lvl { font-size: 15px; color: var(--soft); font-variant-numeric: tabular-nums; }
    .name { font-size: 17px; font-weight: 500; color: var(--ink); }
    .tile:not(.lit) .name { color: var(--soft); }
    svg, ha-icon { transition: color .3s ease-out; }
    ha-icon { --mdc-icon-size: 30px; width: 30px; height: 30px; }
    .bar { position: absolute; left: 0; right: 0; bottom: 0; height: 4px; background: #2b2b2d; }
    .bar i { display: block; height: 4px; background: var(--glow); transition: width .3s ease-out; }
    .drag .bar i { transition: none; }
    @container card (min-width: 640px) { .grid { grid-template-columns: repeat(auto-fill, minmax(176px, 1fr)); } }
    @container card (max-width: 359px) { .part.third:not(.low) { display: none; } }
    /* Narrow: one tile to a row, and one reading in the heading (more only for a low battery), so the name fits. */
    @container card (max-width: 299px) { .grid { grid-template-columns: minmax(0, 1fr); } .head .nm, .area .nm { font-size: 17px; } .part.more:not(.low) { display: none; } }
    @media (prefers-reduced-motion: reduce) { .bar i, svg, ha-icon, .tile, .part, .wave, .pin { transition: none; } }
  `];

  static getConfigElement() { return document.createElement("nsp-light-card-editor"); }
  static getStubConfig(hass?: HomeAssistant): Partial<NspLightConfig> { return { entity: firstOf(hass, "light") ?? "light.example", fitting: "bulb" }; }

  /** Brightness being dragged to, per light, shown until Home Assistant catches up. */
  @state() private _pct: Record<string, number> = {};
  @state() private _dragging?: string;
  private _clear?: number;

  private _tick?: number;
  /** One tap and hold reader per header part (and the area name). */
  private _g = new Map<string, ReturnType<typeof gestures>>();

  override setConfig(config: NspLightConfig) {
    if (!config?.entity && !Array.isArray(config?.lights) && !this.heads(config ?? {})) throw new Error("Choose a light (entity), list a room's lights (lights), or add readings or an override to its heading");
    super.setConfig(config);
  }
  protected watched() { const c = this._config!; return [...lightRowsOf(c).map((r) => r.entity), ...headerItems(c).map((x) => x.entity), ...(c.override ? [c.override] : [])]; }
  /** Whether it has the slim heading in place of the room's own. */
  protected heads(cfg: Partial<NspLightConfig>) { return hasHeader(cfg); }
  /** One light is a 6-column tile; a room, or the header alone, is 12 wide. */
  private get _wide() { const c = this._config ?? { type: "" }; return isRoom(c) || !c.entity; }
  override getCardSize() { return this._wide ? 1 + 2 * Math.ceil(lightRowsOf(this._config!).length / 2) : 2; }
  override getGridOptions() {
    return this._wide ? { columns: 12, rows: "auto", min_columns: 6 } : { columns: 6, rows: "auto", min_columns: 3, min_rows: 2 };
  }
  override connectedCallback() {
    super.connectedCallback();
    // "12 min" moves on by itself; nothing else on the card redraws between state changes.
    if (headerItems(this._config ?? {}).length) this._tick = window.setInterval(() => this.requestUpdate(), 30_000);
  }
  override disconnectedCallback() { super.disconnectedCallback(); clearTimeout(this._clear); clearInterval(this._tick); this._pct = {}; this._dragging = undefined; }

  private _act(a: ActionConfig, entity?: string) { runAction(this, this._hass!, a, entity); }
  private _fire = new Map<string, (g: Gesture) => void>();
  /** The tap and hold reader for a header part. It lives as long as the card; what it does is refreshed each render. */
  private _gest(key: string, fire: (g: Gesture) => void) {
    this._fire.set(key, fire);
    let g = this._g.get(key);
    if (!g) { g = gestures((x) => this._fire.get(key)?.(x), () => false); this._g.set(key, g); }
    return g;
  }

  private _call(service: string, entity_id: string | string[], data: Record<string, unknown> = {}) { this._hass!.callService("light", service, { entity_id, ...data }); }
  private _settle() { clearTimeout(this._clear); this._clear = window.setTimeout(() => { this._pct = {}; }, 1500); }
  private _set(id: string, pct: number) { this._pct = { ...this._pct, [id]: pct }; }

  /** Tap switches, hold opens more-info, sliding sideways dims (sent every 250 ms and on release). */
  private _down(e: PointerEvent, t: NspLightTile) {
    if (e.button !== 0 || !t.available) return;
    const el = e.currentTarget as HTMLElement, w = el.getBoundingClientRect().width || 1, x0 = e.clientX, y0 = e.clientY, b0 = t.on ? t.pct : 0;
    let dragging = false, held = false, last = 0, pct = b0;
    const timer = window.setTimeout(() => { held = true; this._act(t.hold ?? { action: "more-info" }, t.entity); }, 500);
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
      else if (!held) this._tap(t);
    };
    const cancel = () => { held = true; up(); };
    el.addEventListener("pointermove", move); el.addEventListener("pointerup", up); el.addEventListener("pointercancel", cancel);
  }
  /** Switches the light, unless the tile's tap_action says otherwise. */
  private _tap(t: NspLightTile) { if (t.tap && t.tap.action !== "toggle") this._act(t.tap, t.entity); else this._call("toggle", t.tap?.entity ?? t.entity); }
  private _key(e: KeyboardEvent, t: NspLightTile) {
    if (!t.available) return;
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); this._tap(t); return; }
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
    return html`<div class=${cls} style="--glow:${t.glow};--gl:${glowStrength(t.pct)}" role="button" tabindex=${t.available ? 0 : -1} aria-pressed=${lit ? "true" : "false"} aria-label=${t.label}
      aria-disabled=${t.available ? "false" : "true"} @pointerdown=${(e: PointerEvent) => this._down(e, raw)} @keydown=${(e: KeyboardEvent) => this._key(e, raw)}
      @contextmenu=${(e: Event) => e.preventDefault()}>
      <div class="top">${t.icon ? html`<ha-icon .icon=${t.icon}></ha-icon>` : lightIcon(t.fitting, 30)}<span class="lvl">${t.level}</span></div>
      <div class="name cut">${t.name}</div>
      ${t.dimmable ? html`<div class="bar"><i style="width:${lit ? t.pct : 0}%"></i></div>` : nothing}
    </div>`;
  }

  /** One reading in the header. Motion and battery have their own drawings; anything else, or a chosen icon, is an icon. */
  private _item(v: NspHeaderItemView, i: number) {
    const h = this._gest(`item${i}`, (g) => { if (g !== "double_tap") this._act(g === "tap" ? v.tap : v.hold, v.entity); });
    const s = this._hass!.states[v.entity];
    const icon = v.icon ? (v.stateIcon && s && customElements.get("ha-state-icon") ? html`<ha-state-icon .hass=${this._hass} .stateObj=${s}></ha-state-icon>` : html`<ha-icon .icon=${v.icon}></ha-icon>`)
      : v.kind === "motion" ? html`<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="2" fill="currentColor" stroke="none"></circle><path class="wave" d=${WAVES} pathLength="1"></path></svg>`
      : html`<svg width="22" height="12" viewBox="0 0 22 12" fill="none" aria-hidden="true"><rect x=".75" y=".75" width="18" height="10.5" rx="2.5" stroke="currentColor" stroke-width="1.5"></rect><rect x="20" y="4" width="1.6" height="4" rx=".8" fill="currentColor"></rect><rect x="2.5" y="2.5" width=${(14 * v.pct / 100).toFixed(1)} height="7" rx="1.2" fill="currentColor"></rect></svg>`;
    const said = v.kind === "motion" && !v.now && v.text !== "–" ? `${v.text} ago` : v.text;
    return html`<button class="part ${i ? "more" : ""} ${i > 1 ? "third" : ""} ${v.now ? "now" : ""} ${v.low ? "low" : ""}" style=${v.colour ? `color:${v.colour}` : ""} aria-label=${`${v.name}: ${said}`}
      @pointerdown=${h.down} @pointermove=${h.move} @pointerup=${h.up} @pointercancel=${h.cancel} @keydown=${h.key} @contextmenu=${(e: Event) => e.preventDefault()}>
      ${icon}<span class="cut">${v.text}</span></button>`;
  }

  /** The section's name, up to three readings and the hold pin, on one 44 px line. */
  private _header(tiles: NspLightTile[]) {
    const hass = this._hass!, cfg = this._config!, on = tiles.filter((t) => t.available && t.on);
    const name = cfg.name ?? (cfg.entity ? "" : "Section");
    // Holding the name switches every light on the card off.
    const nh = this._gest("name", (g) => { if (g === "hold" && on.length) this._call("turn_off", on.map((t) => t.entity)); });
    const held = cfg.override ? hass.states[cfg.override]?.state === "on" : false;
    const oh = this._gest("override", (g) => { if (g !== "double_tap") this._act(partAction(cfg, "override", g), cfg.override); });
    return html`<div class="head area">
      <div class="nm cut" @pointerdown=${nh.down} @pointermove=${nh.move} @pointerup=${nh.up} @pointercancel=${nh.cancel} @contextmenu=${(e: Event) => e.preventDefault()}>${name}</div>
      ${headerItems(cfg).map((x, i) => this._item(headerItemView(hass, x), i))}
      ${cfg.override ? html`<button class="pin ${held ? "held" : ""}" aria-pressed=${held ? "true" : "false"} aria-label=${`Hold ${name || nameOf(hass.states[cfg.override], cfg.override)} on`}
          @pointerdown=${oh.down} @pointermove=${oh.move} @pointerup=${oh.up} @pointercancel=${oh.cancel} @keydown=${oh.key} @contextmenu=${(e: Event) => e.preventDefault()}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d=${PIN}></path></svg></button>` : nothing}
    </div>`;
  }

  override render() {
    const hass = this._hass!, cfg = this._config!;
    const tiles = lightRowsOf(cfg).map((r) => lightTile(hass, r, cfg.colour));
    const head = this.heads(cfg);
    if (!isRoom(cfg) && cfg.entity && !head) return html`<ha-card>${tiles[0] ? this._tile(tiles[0]) : nothing}</ha-card>`;
    if (isRoom(cfg) && !tiles.length && !head) return html`<ha-card><div class="empty">Add a light in the card's settings</div></ha-card>`;
    const on = tiles.filter((t) => t.available && t.on);
    return html`<ha-card class="room">
      ${head ? this._header(tiles) : cfg.name ? html`<div class="head"><div class="nm cut">${cfg.name}<span>${on.length ? `${on.length} on` : "All off"}</span></div>
        ${on.length ? html`<button class="off" @click=${() => this._call("turn_off", on.map((t) => t.entity))}>All off</button>` : nothing}</div>` : nothing}
      ${tiles.length ? html`<div class="grid">${tiles.map((t) => this._tile(t))}</div>` : nothing}
    </ha-card>`;
  }
}

/** A heading on its own: a name, any readings and the hold pin, 12 wide and 44 px tall. */
export class NspSectionHeaderCard extends NspLightCard {
  static override getConfigElement() { return document.createElement("nsp-section-header-card-editor"); }
  static override getStubConfig(): Partial<NspLightConfig> { return { name: "Section" }; }
  protected override heads() { return true; }
}
/** Its name until 0.51.0, kept so dashboards that use it still work. */
export class NspAreaCard extends NspSectionHeaderCard {}
