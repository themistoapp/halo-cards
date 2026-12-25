import { css, html, nothing } from "lit";
import { state } from "lit/decorators.js";
import { fireMoreInfo } from "../../shared/util";
import type { HomeAssistant } from "../../shared/types";
import { ICONS } from "../energy/icons";
import { setMode, watchedEntities } from "../energy/logic";
import { FIGURE, NspCard, nspStyles } from "./base";
import { nspEnergyView, type NspEnergyConfig, type NspEnergyView } from "./energy-logic";
import { STREAM_SATIN } from "./stream-satin";

/** How long the reserve slider stays open with nobody touching it. */
const OPEN_MS = 10_000;
/** How long a change is shown before Home Assistant confirms it. */
const WAIT_MS = 8_000;

/** An EcoFlow STREAM: its picture with the light strip filled to the charge, what it is doing, and solar, grid and house. */
export class NspEnergyCard extends NspCard<NspEnergyConfig> {
  static override styles = [nspStyles, css`
    ha-card { min-height: 328px; font-variant-numeric: tabular-nums; }
    .main { flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(0, 1fr) auto; grid-template-rows: auto minmax(0, 1fr); column-gap: 24px; padding: 16px var(--pad); }
    .who { text-align: left; align-self: start; }
    .nm { font-weight: 500; }
    .sub { margin-top: 6px; font-size: 15px; color: var(--quiet); }
    .sub b { font-weight: 500; color: var(--soft); }
    .sub b.held { color: var(--warn); }
    .fig { margin-top: 14px; font-size: ${FIGURE}; font-weight: 300; line-height: 1; letter-spacing: -.5px; white-space: nowrap; }
    .u { margin-left: 3px; font-size: 15px; font-weight: 400; letter-spacing: 0; color: var(--quiet); }

    /* The picture keeps its shape. The strip is drawn over the one on the device. */
    .dev { grid-column: 2; grid-row: 1 / 3; position: relative; align-self: center; height: 248px; aspect-ratio: 288 / 480; }
    .dev img { display: block; width: 100%; height: 100%; }
    .led { position: absolute; left: 58.75%; top: 42.1%; height: 47.4%; width: max(2.5px, 2%); transform: translateX(-50%); border-radius: 9px; background: #58585b; }
    .led i { position: absolute; inset: auto 0 0; border-radius: 9px; background: var(--led); transition: height .6s ease-out; }
    .led i::before { content: ""; position: absolute; inset: -3px -5px; border-radius: 9px; background: var(--led); opacity: .16; }
    .good { --led: var(--good); } .ink { --led: var(--ink); } .warn { --led: var(--warn); }

    .rs { align-self: end; }
    .rd { display: flex; align-items: center; gap: 12px; width: 100%; height: 44px; box-sizing: border-box; text-align: left; }
    .rd + .rd { border-top: 1px solid var(--line); }
    .rd svg { flex: none; width: 22px; height: 22px; fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; color: var(--quiet); }
    .rd .l { flex: 1; min-width: 0; font-size: 15px; color: var(--quiet); }
    .rd .v { font-size: 21px; font-weight: 300; white-space: nowrap; color: var(--quiet); }
    .rd .u { font-size: 13px; }
    .live svg, .live .v { color: var(--ink); }

    .bar { flex: none; height: 48px; box-sizing: border-box; display: flex; border-top: 1px solid var(--line); }
    .bar button { flex: 1 1 auto; padding: 0 8px; font-size: 15px; color: var(--quiet); white-space: nowrap; }
    .bar button + button { border-left: 1px solid var(--line); }
    .bar [aria-checked=true] { color: var(--ink); font-weight: 500; }
    .bar [aria-checked=true]::before { content: ""; display: inline-block; width: 6px; height: 6px; margin-right: 8px; border-radius: 3px; background: var(--good); vertical-align: 2px; }
    .bar .md { flex: 2 1 0; display: flex; }
    .bar .rb { flex: 1 1 0; }
    .bar .md + .rb { border-left: 1px solid var(--line); }
    .rb b { margin-left: 4px; font-weight: 500; color: var(--ink); }

    /* The reserve slider opens over the foot of the card, so the card never changes size. */
    .pop { position: absolute; left: 0; right: 0; bottom: 0; height: 108px; box-sizing: border-box; padding: 6px var(--pad) 8px; background: var(--line); }
    .pop .top { height: 44px; display: flex; align-items: center; gap: 10px; font-size: 15px; color: var(--soft); }
    .pop .top > span::first-letter { text-transform: uppercase; }
    .pop .top > span { display: block; }
    .pop .top b { flex: 1; font-size: 21px; font-weight: 500; color: var(--ink); }
    .pop .ok { min-width: 44px; height: 44px; margin-right: -8px; padding: 0 8px; font-weight: 500; color: var(--ink); }
    input { -webkit-appearance: none; appearance: none; display: block; width: 100%; height: 44px; margin: 0; background: none; cursor: pointer; }
    input::-webkit-slider-runnable-track { height: 6px; border-radius: 3px; background: linear-gradient(to right, var(--ink) var(--p), var(--track) var(--p)); }
    input::-moz-range-track { height: 6px; border-radius: 3px; background: var(--track); }
    input::-moz-range-progress { height: 6px; border-radius: 3px; background: var(--ink); }
    input::-webkit-slider-thumb { -webkit-appearance: none; width: 24px; height: 24px; margin-top: -9px; border-radius: 50%; background: var(--ink); }
    input::-moz-range-thumb { width: 24px; height: 24px; border: 0; border-radius: 50%; background: var(--ink); }

    @container card (max-width: 399px) { .main { column-gap: 16px; } .dev { height: 220px; } .bar button { font-size: 13px; padding: 0 4px; } }
    @container card (max-width: 349px) { .main { column-gap: 12px; } .dev { height: 160px; } .rd { gap: 8px; } }
    /* Half width: a small picture beside the charge, then the readings, then the modes above the reserve. */
    @container card (max-width: 299px) {
      ha-card { min-height: 0; }
      .main { column-gap: 8px; row-gap: 12px; padding: 14px var(--pad) 12px; }
      .sub { margin-top: 4px; font-size: 13px; }
      .sub .d { display: none; }
      .dev { grid-row: 1; height: 88px; align-self: end; }
      .rs { grid-column: 1 / 3; border-top: 1px solid var(--line); }
      .pop .long { display: none; }
      .bar { height: auto; flex-direction: column; }
      .bar .md, .bar .rb { flex: none; height: 48px; }
      .bar .md + .rb { border-left: 0; border-top: 1px solid var(--line); }
      .bar [aria-checked=true]::before { display: none; }
    }
    @container card (min-width: 640px) { .dev { margin-right: 6cqw; } }
    @media (prefers-reduced-motion: reduce) { .led i { transition: none; } }
  `];

  static getConfigElement() { return document.createElement("nsp-energy-card-editor"); }
  static getStubConfig(): Partial<NspEnergyConfig> { return { name: "EcoFlow" }; }

  @state() private _open = false;
  /** Reserve being dragged, or sent and not yet confirmed. */
  @state() private _reserve?: number;
  @state() private _mode?: "self" | "ai";
  private _dragging = false;
  private _shut?: number;
  private _reserveClear?: number;
  private _modeClear?: number;

  protected watched(_hass: HomeAssistant) { return watchedEntities(this._config!); }
  override getCardSize() { return 6; }
  override getGridOptions() { return { ...super.getGridOptions(), min_rows: 6 }; }
  override disconnectedCallback() {
    super.disconnectedCallback();
    clearTimeout(this._shut); clearTimeout(this._reserveClear); clearTimeout(this._modeClear);
    this._open = false; this._dragging = false; this._reserve = undefined; this._mode = undefined;
  }

  protected override willUpdate() {
    const v = nspEnergyView(this._hass!, this._config!);
    if (!this._dragging && this._reserve === v.reserve?.value) this._reserve = undefined;
    if (this._mode && this._mode === v.mode?.selected) this._mode = undefined;
    if (!v.reserve) this._open = false;
  }

  private _keepOpen() { clearTimeout(this._shut); this._shut = window.setTimeout(() => this._close(false), OPEN_MS); }
  private async _show() {
    this._open = true; this._keepOpen();
    await this.updateComplete;
    this.renderRoot.querySelector<HTMLInputElement>(".pop input")?.focus({ preventScroll: true });
  }
  private async _close(focus = true) {
    clearTimeout(this._shut);
    if (this._dragging) { this._dragging = false; this._reserve = undefined; }
    this._open = false;
    await this.updateComplete;
    if (focus) this.renderRoot.querySelector<HTMLElement>(".rb")?.focus({ preventScroll: true });
  }
  private _drag(e: Event) {
    clearTimeout(this._reserveClear);
    this._dragging = true; this._reserve = Number((e.target as HTMLInputElement).value); this._keepOpen();
  }
  private _set(e: Event, entity: string) {
    const value = Number((e.target as HTMLInputElement).value);
    this._dragging = false; this._reserve = value; this._keepOpen();
    clearTimeout(this._reserveClear);
    this._reserveClear = window.setTimeout(() => { this._reserve = undefined; }, WAIT_MS);
    this._hass!.callService("number", "set_value", { entity_id: entity, value });
  }
  private _pick(m: NonNullable<NspEnergyView["mode"]>, which: "self" | "ai") {
    if ((this._mode ?? m.selected) === which) return;
    setMode(this._hass!, m, which);
    this._mode = which;
    clearTimeout(this._modeClear);
    this._modeClear = window.setTimeout(() => { this._mode = undefined; }, WAIT_MS);
  }

  private _bar(v: NspEnergyView) {
    const sel = this._mode ?? v.mode?.selected;
    if (!v.mode && !v.reserve) return nothing;
    return html`<div class="bar" ?inert=${this._open}>
      ${v.mode ? html`<div class="md" role="radiogroup" aria-label="Operating mode">${([["self", "Self-powered"], ["ai", "AI"]] as const).map(([k, l]) =>
        html`<button role="radio" aria-checked=${String(sel === k)} @click=${() => this._pick(v.mode!, k)}>${l}</button>`)}</div>` : nothing}
      ${v.reserve ? html`<button class="rb" aria-expanded=${String(this._open)} @click=${this._show}>Reserve<b>${Math.round(this._reserve ?? v.reserve.value)}%</b></button>` : nothing}</div>`;
  }
  private _pop(r: NonNullable<NspEnergyView["reserve"]>) {
    const value = this._reserve ?? r.value, p = ((value - r.min) / Math.max(r.max - r.min, 1)) * 100;
    return html`<div class="pop" role="group" aria-label="Backup reserve" @keydown=${(e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); this._close(); } }}>
      <div class="top"><span><span class="long">Backup </span>reserve</span><b>${Math.round(value)}%</b><button class="ok" @click=${() => this._close()}>Done</button></div>
      <input type="range" aria-label="Backup reserve" min=${r.min} max=${r.max} step=${r.step} .value=${String(value)} style="--p:${p}%"
        @input=${this._drag} @change=${(e: Event) => this._set(e, r.entity)} /></div>`;
  }

  override render() {
    const cfg = this._config!, v = nspEnergyView(this._hass!, cfg, this._reserve), soc = v.soc;
    const more = () => { const id = cfg.battery_soc ?? cfg.battery_power; if (id) fireMoreInfo(this, id); };
    if (!v.status && !v.readings.length && !v.mode && !v.reserve) return html`<ha-card><div class="empty">Choose your battery's entities in the card editor.</div></ha-card>`;
    return html`<ha-card class=${v.strip}>
      <div class="main">
        <button class="who" @click=${more}><div class="nm cut">${cfg.name ?? "EcoFlow"}</div>
          ${v.status ? html`<div class="sub cut"><b class=${v.held ? "held" : ""}>${v.status}</b>${v.detail ? html`<span class="d"> · ${v.detail}</span>` : nothing}</div>` : nothing}
          ${soc !== undefined ? html`<div class="fig">${Math.round(soc)}<span class="u">%</span></div>` : nothing}</button>
        <button class="dev" aria-label=${soc !== undefined ? `Battery ${Math.round(soc)}%` : "Battery"} @click=${more}><img src=${STREAM_SATIN} alt="" />
          ${soc !== undefined ? html`<span class="led"><i style="height:${soc}%"></i></span>` : nothing}</button>
        ${v.readings.length ? html`<div class="rs" ?inert=${this._open}>${v.readings.map((r) => html`<button class="rd ${r.live ? "live" : ""}" @click=${() => fireMoreInfo(this, r.entity)}>
          <svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[r.key]}</svg><span class="l cut">${r.label}</span><span class="v">${r.value}<span class="u">${r.unit}</span></span></button>`)}</div>` : nothing}
      </div>
      ${this._bar(v)}${this._open && v.reserve ? this._pop(v.reserve) : nothing}</ha-card>`;
  }
}
