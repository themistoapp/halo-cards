import { LitElement, css, html, nothing } from "lit";
import { mark, servicesStyles } from "../services/parts";
import type { Health } from "../services/logic";

export interface Tick { name: string; health: Health }
export interface StatusRow { label: string; value: string; bad?: boolean }

const OPEN_MS = 10_000;

/** Ticks for a title bar. Pointing at them, or tapping them, opens a small panel with the details, such as uptime. */
export class NspStatus extends LitElement {
  static override properties = { ticks: { attribute: false }, rows: { attribute: false }, _open: { state: true } };
  static override styles = [servicesStyles, css`
    :host { display: block; height: 18px; font-variant-numeric: tabular-nums; }
    button { all: unset; box-sizing: border-box; position: relative; display: flex; align-items: center; gap: 14px; height: 18px; white-space: nowrap; cursor: pointer; -webkit-tap-highlight-color: transparent; }
    button:disabled { cursor: inherit; }
    /* At least 44 px to touch, without making the title bar taller. */
    button::after { content: ""; position: absolute; inset: -13px -12px; min-width: 44px; }
    button:focus-visible { outline: 2px solid var(--ink); outline-offset: 4px; border-radius: 4px; }
    .t { display: flex; align-items: center; gap: 4px; }
    .mark { width: 18px; height: 18px; }
    .pop { position: absolute; z-index: 3; top: 44px; right: calc(var(--pad) - 8px); box-sizing: border-box; min-width: 200px; max-width: calc(100% - 2 * var(--pad) + 16px); padding: 4px 14px; border-radius: 8px; background: #2f2f31; box-shadow: 0 6px 20px rgba(0, 0, 0, .5); font-size: 15px; color: var(--soft); }
    .r { min-height: 36px; display: flex; align-items: center; justify-content: space-between; gap: 20px; white-space: nowrap; }
    .r + .r { border-top: 1px solid var(--track); }
    .r b { font-weight: 500; color: var(--ink); }
    .r b.bad { color: var(--bad); }
    /* No room for more than one name: the panel has them. */
    @container card (max-width: 349px) { .many i { display: none; } .many { gap: 8px; } }
    @container card (max-width: 299px) { .pop { min-width: 0; font-size: 13px; } .r { gap: 12px; } }
    i { font-style: normal; }
  `];

  declare ticks: Tick[];
  declare rows: StatusRow[];
  declare _open: boolean;
  private _timer?: number;
  private _mouse = false;

  constructor() { super(); this.ticks = []; this.rows = []; this._open = false; }

  override disconnectedCallback() { super.disconnectedCallback(); this._show(false); }

  private _away = (e: Event) => { if (!e.composedPath().includes(this)) this._show(false); };

  private _show(open: boolean, forGood = false) {
    clearTimeout(this._timer);
    this._open = open;
    window.removeEventListener("pointerdown", this._away, true);
    if (!open) return;
    window.addEventListener("pointerdown", this._away, true);
    if (!forGood) this._timer = window.setTimeout(() => this._show(false), OPEN_MS);
  }
  private _over(e: PointerEvent, over: boolean) { if (e.pointerType === "mouse") { this._mouse = over; this._show(over, true); } }
  /** The card behind may open something of its own when tapped. */
  private _tap(e: Event) { e.stopPropagation(); if (!this._mouse) this._show(!this._open); }
  private _key(e: KeyboardEvent) { if (e.key === "Escape") this._show(false); if (e.key === "Enter" || e.key === " ") e.stopPropagation(); }

  override render() {
    const has = this.rows.length > 0;
    return html`<button class=${this.ticks.length > 1 ? "many" : ""} ?disabled=${!has} aria-expanded=${this._open ? "true" : "false"} @click=${this._tap} @keydown=${this._key}
        @pointerenter=${(e: PointerEvent) => this._over(e, true)} @pointerleave=${(e: PointerEvent) => this._over(e, false)}>
        ${this.ticks.map((x) => html`<span class="t ${x.health === "down" ? "bad" : ""}" title=${has ? nothing : x.name}><i>${x.name}</i>${mark(x.health)}</span>`)}</button>
      ${this._open && has ? html`<div class="pop" role="status" @click=${(e: Event) => { e.stopPropagation(); this._show(false); }}>${this.rows.map((r) => html`<div class="r"><span>${r.label}</span><b class=${r.bad ? "bad" : ""}>${r.value}</b></div>`)}</div>` : nothing}`;
  }
}
if (!customElements.get("nsp-status")) customElements.define("nsp-status", NspStatus);

export const statusView = (ticks: Tick[], rows: StatusRow[]) => html`<nsp-status .ticks=${ticks} .rows=${rows}></nsp-status>`;
