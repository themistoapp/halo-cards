import { LitElement, html, nothing, svg } from "lit";
import { state } from "lit/decorators.js";
import { styleMap } from "lit/directives/style-map.js";
import { registerBloomProps } from "../../shared/bloom";
import type { HomeAssistant } from "../../shared/types";
import { clamp, fireMoreInfo, observeSize } from "../../shared/util";
import { fitting } from "./fitting";
import {
  capsOf, coloursFor, css, headline, intensity, isSelected, nameOf, pickLayout, readLight, status, swatchCss, swatchService, whitesFor,
  type Caps, type HaloSingleLightConfig, type LightState, type Swatch,
} from "./logic";
import { styles } from "./styles";

registerBloomProps();

const BULB = svg`<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3Z"/>`;
const SUN_LO = svg`<circle cx="12" cy="12" r="3"/><path d="M12 5v1M12 18v1M5 12h1M18 12h1"/>`;
const SUN_HI = svg`<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>`;
const BACK = svg`<path d="M15 5l-7 7 7 7"/>`;
const line = (p: unknown) => html`<svg class="ln" viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;

/** Which swatches are showing in place of the brightness track: whites, colours, or none. */
type Panel = "w" | "c" | undefined;

export class HaloSingleLightCard extends LitElement {
  static override styles = styles;

  static getConfigElement() { return document.createElement("halo-single-light-card-editor"); }
  static getStubConfig(hass?: HomeAssistant): Partial<HaloSingleLightConfig> {
    return { entity: Object.keys(hass?.states ?? {}).find((e) => e.startsWith("light.")) ?? "light.example" };
  }

  @state() private _config?: HaloSingleLightConfig;
  @state() private _hass?: HomeAssistant;
  @state() private _w = 0;
  @state() private _panel: Panel;
  /** Brightness being dragged to, shown until Home Assistant catches up. */
  @state() private _pct?: number;
  @state() private _dragging = false;
  private _unobserve?: () => void;
  private _clear?: number;

  setConfig(config: HaloSingleLightConfig) {
    if (!config || typeof config !== "object") throw new Error("Invalid configuration");
    if (!config.entity) throw new Error("Choose a light");
    this._config = config;
  }
  set hass(hass: HomeAssistant) {
    const old = this._hass;
    this._hass = hass;
    if (this._config && (!old || old.states[this._config.entity] !== hass.states[this._config.entity] || old.themes?.darkMode !== hass.themes?.darkMode)) this.requestUpdate();
  }
  getCardSize() { return 2; }
  /** Two rows tall at any width: the 12 x 2 bar, or the 6 x 2 mini. */
  getGridOptions() {
    return this._config?.layout === "mini"
      ? { columns: 6, rows: 2, min_columns: 3, min_rows: 2, max_rows: 2 }
      : { columns: 12, rows: 2, min_columns: 3, min_rows: 2, max_rows: 2 };
  }

  override connectedCallback() {
    super.connectedCallback();
    this._unobserve = observeSize(this, (w) => { if (Math.abs(w - this._w) > 1) this._w = w; });
  }
  override disconnectedCallback() { super.disconnectedCallback(); this._unobserve?.(); clearTimeout(this._clear); }
  override shouldUpdate() { return !!this._config && !!this._hass; }

  private get _id() { return this._config!.entity; }
  private _call(service: string, data: Record<string, unknown> = {}) { this._hass!.callService("light", service, { entity_id: this._id, ...data }); }
  private _toggle() { this._call("toggle"); }
  /** What HA says, with a brightness being dragged laid over it. */
  private _shown(l: LightState): LightState {
    return this._pct === undefined ? l : { ...l, on: l.available, pct: this._pct };
  }
  private _settle() { clearTimeout(this._clear); this._clear = window.setTimeout(() => { this._pct = undefined; }, 1500); }
  private _dim(pct: number) { this._pct = pct; this._call("turn_on", { brightness_pct: pct }); }

  /** Tap toggles, holding opens more-info. */
  private _press(e: PointerEvent) {
    if (e.button !== 0) return;
    const el = e.currentTarget as HTMLElement, x0 = e.clientX, y0 = e.clientY;
    let held = false;
    const timer = window.setTimeout(() => { held = true; fireMoreInfo(this, this._id); }, 500);
    const move = (ev: PointerEvent) => { if (Math.hypot(ev.clientX - x0, ev.clientY - y0) > 10) { clearTimeout(timer); held = true; } };
    const up = () => {
      clearTimeout(timer);
      el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", cancel);
      if (!held) this._toggle();
    };
    const cancel = () => { held = true; up(); };
    el.addEventListener("pointermove", move); el.addEventListener("pointerup", up); el.addEventListener("pointercancel", cancel);
  }
  private _key(e: KeyboardEvent) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); this._toggle(); } }

  /** Drag along the brightness track. The value follows the finger and is sent every 250 ms and on release. */
  private _drag(e: PointerEvent) {
    if (e.button !== 0) return;
    e.preventDefault();
    const el = e.currentTarget as HTMLElement, r = el.getBoundingClientRect();
    let last = 0;
    const at = (ev: PointerEvent) => clamp(Math.round(((ev.clientX - r.left) / r.width) * 100), 1, 100);
    const move = (ev: PointerEvent) => {
      this._pct = at(ev);
      if (Date.now() - last > 250) { last = Date.now(); this._call("turn_on", { brightness_pct: this._pct }); }
    };
    const up = (ev: PointerEvent) => {
      el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up);
      this._dragging = false;
      this._dim(at(ev)); this._settle();
    };
    clearTimeout(this._clear);
    el.setPointerCapture(e.pointerId);
    this._dragging = true;
    this._pct = at(e);
    el.addEventListener("pointermove", move); el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
  }
  private _trackKey(e: KeyboardEvent, l: LightState) {
    const d = e.key === "ArrowRight" || e.key === "ArrowUp" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowDown" ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    this._dim(clamp((l.on ? l.pct : 0) + d * 5, 1, 100));
    this._settle();
  }

  /** Mini: tap toggles, hold opens more-info, sliding sideways dims. */
  private _miniDown(e: PointerEvent, l: LightState, caps: Caps) {
    if (e.button !== 0) return;
    const el = e.currentTarget as HTMLElement, r = el.getBoundingClientRect(), x0 = e.clientX, y0 = e.clientY, b0 = l.on ? l.pct : 0;
    let dragging = false, held = false, last = 0;
    const timer = window.setTimeout(() => { held = true; fireMoreInfo(this, this._id); }, 500);
    const move = (ev: PointerEvent) => {
      if (Math.hypot(ev.clientX - x0, ev.clientY - y0) > 8) clearTimeout(timer);
      if (!caps.dimmable || held) return;
      if (!dragging && Math.abs(ev.clientX - x0) > 8 && Math.abs(ev.clientX - x0) > Math.abs(ev.clientY - y0)) { dragging = true; el.setPointerCapture(ev.pointerId); this._dragging = true; }
      if (!dragging) return;
      this._pct = clamp(Math.round(b0 + ((ev.clientX - x0) / r.width) * 100), 1, 100);
      if (Date.now() - last > 250) { last = Date.now(); this._call("turn_on", { brightness_pct: this._pct }); }
    };
    const up = () => {
      clearTimeout(timer);
      el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up);
      if (dragging) { this._dragging = false; this._call("turn_on", { brightness_pct: this._pct }); this._settle(); }
      else if (!held) this._toggle();
    };
    el.addEventListener("pointermove", move); el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
  }

  private _thumb() {
    const fit = this._config!.fitting;
    if (fit && fit !== "none") return html`<span class="thumb">${fitting(fit)}</span>`;
    return html`<span class="cico">${this._config!.icon ? html`<ha-icon .icon=${this._config!.icon}></ha-icon>` : line(BULB)}</span>`;
  }
  private _track(l: LightState) {
    const pct = l.on ? l.pct : 0;
    return html`<div class="track ${this._dragging ? "drag" : ""}" role="slider" tabindex="0" aria-label="Brightness" aria-valuemin="1" aria-valuemax="100" aria-valuenow=${pct}
      @pointerdown=${(e: PointerEvent) => this._drag(e)} @keydown=${(e: KeyboardEvent) => this._trackKey(e, l)}>
      <div class="fill" style="width:${pct}%"></div>${pct ? html`<div class="grip" style="left:${pct}%"></div>` : nothing}
      <span class="ti l">${line(SUN_LO)}</span><span class="ti r">${line(SUN_HI)}</span></div>`;
  }
  /** The two buttons that swap the track for the whites or the colours (a second tap puts the track back). */
  private _menu(whites: Swatch[], colours: Swatch[]) {
    const one = (p: "w" | "c", label: string) => html`<button class="mb ${p}" aria-label=${label} title=${label} aria-expanded=${this._panel === p ? "true" : "false"}
      @click=${() => { this._panel = this._panel === p ? undefined : p; }}><i></i></button>`;
    return html`<div class="menu">${whites.length ? one("w", "Whites") : nothing}${colours.length ? one("c", "Colours") : nothing}</div>`;
  }
  /** A row of swatches with a way back to the track. Picking one sets it and puts the track back. */
  private _strip(list: Swatch[], l: LightState, caps: Caps, kind: "w" | "c") {
    const one = (p: Swatch) => html`<button aria-label=${p.name} title=${p.name} aria-pressed=${isSelected(p, l) ? "true" : "false"} style="--c:${swatchCss(p)}"
      @click=${() => { this._pct = undefined; this._panel = undefined; this._call("turn_on", swatchService(p, caps)); }}></button>`;
    return html`<div class="strip">
      <button class="back" aria-label="Back to brightness" @click=${() => { this._panel = undefined; }}>${line(BACK)}</button>
      <div class="sw ${kind}" role="group" aria-label=${kind === "w" ? "Whites" : "Colours"}>${list.map(one)}</div></div>`;
  }

  private _compact(name: string, l: LightState, caps: Caps) {
    const whites = l.available ? whitesFor(caps) : [], colours = l.available ? coloursFor(caps) : [];
    const panel = this._panel === "w" && whites.length ? "w" : this._panel === "c" && colours.length ? "c" : undefined;
    const bottom = panel ? this._strip(panel === "w" ? whites : colours, l, caps, panel) : caps.dimmable && l.available ? this._track(l) : nothing;
    return html`<div class="inner compact ${bottom === nothing ? "solo" : ""}"><div class="crow">
        <button class="tog" aria-label="${name}: turn on or off" @pointerdown=${(e: PointerEvent) => this._press(e)} @keydown=${(e: KeyboardEvent) => this._key(e)} @contextmenu=${(e: Event) => e.preventDefault()}>${this._thumb()}</button>
        <div class="ctx"><div class="nm">${name}</div><div class="st">${status(l, caps.dimmable)}</div></div>
        ${this._menu(whites, colours)}
      </div>${bottom}</div>`;
  }
  private _mini(name: string, l: LightState, caps: Caps) {
    return html`<div class="inner mini" role="button" tabindex="0" aria-label="${name}, ${headline(l)}" @pointerdown=${(e: PointerEvent) => this._miniDown(e, l, caps)}
      @keydown=${(e: KeyboardEvent) => this._key(e)} @contextmenu=${(e: Event) => e.preventDefault()}>
      ${this._thumb()}<div class="nm">${name}</div>
      ${this._dragging ? html`<div class="lvl"><i style="width:${l.pct}%"></i></div>` : nothing}</div>`;
  }

  override render() {
    const cfg = this._config!, hass = this._hass!;
    const s = hass.states[cfg.entity];
    const caps = capsOf(s);
    const l = this._shown(readLight(s, cfg));
    const name = nameOf(hass, cfg);
    const dark = !!hass.themes?.darkMode;
    const layout = pickLayout(cfg, this._w);
    const i = intensity(l.on, caps.dimmable, l.pct);
    // The glow spreads from the picture or icon.
    const [bx, by, bw, bh] = layout === "compact" ? ["0%", "30%", 130, 170] : ["8%", "10%", 170, 190];
    const vars = { "--glow": css(l.glow), "--c0": css(l.glow), "--i": i.toFixed(2), "--bx": bx, "--by": by, "--bw": (bw * i).toFixed(1), "--bh": (bh * i).toFixed(1) };
    return html`<ha-card class="${dark ? "dark" : ""} ${l.on ? "on" : "off"} ${l.available ? "" : "na"} ${cfg.shadow === false ? "" : "halo-shadow"}" style=${styleMap(vars)}>
      <div class="bg"></div><div class="grain"></div>${layout === "mini" ? this._mini(name, l, caps) : this._compact(name, l, caps)}
    </ha-card>`;
  }
}
