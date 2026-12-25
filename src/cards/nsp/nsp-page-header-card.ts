import { css, html, nothing } from "lit";
import { gestures, runAction, type Gesture } from "../../shared/actions";
import type { HomeAssistant } from "../../shared/types";
import { NspCard, nspStyles } from "./base";
import { dateLine, statusViews, statusesOf, type NspPageHeaderConfig, type StatusView } from "./page-logic";

const GAP = 14, APART = 16;

/** The top of a page: its title with a few statuses beside it, and the time and date underneath. It has no card behind it, so its text follows the dashboard's theme. */
export class NspPageHeaderCard extends NspCard<NspPageHeaderConfig> {
  static override styles = [nspStyles, css`
    ha-card { min-height: 0; background: none; overflow: visible; display: grid; grid-template-columns: minmax(0, 1fr) auto; align-content: center; align-items: center; column-gap: ${APART}px; padding: 8px var(--pad) 12px; font-variant-numeric: tabular-nums;
      --ink: var(--primary-text-color, #f2f2f2); --soft: var(--secondary-text-color, #b9b9bb); color: var(--ink); }
    ha-card.light { --warn: #9a5b00; --good: #1c7a33; }
    .t { font-size: 40px; line-height: 46px; font-weight: 500; letter-spacing: -.4px; }
    .d { grid-column: 1 / -1; margin-top: 2px; font-size: 17px; line-height: 22px; color: var(--soft); }
    .ss { display: flex; gap: ${GAP}px; }
    .low .ss { grid-column: 1 / -1; grid-row: 3; flex-wrap: wrap; row-gap: 0; }
    .ss button { flex: none; display: flex; align-items: center; gap: 6px; max-width: 100%; height: 44px; font-size: 15px; color: var(--soft); }
    .ss button.warn, .ss button.warn .i { color: var(--warn); }
    .good .i { color: var(--good); }
    .i { flex: none; width: 20px; height: 20px; display: inline-flex; --mdc-icon-size: 20px; }
    @container card (max-width: 299px) { .t { font-size: 28px; line-height: 34px; } .d { font-size: 15px; } }
  `];

  static getConfigElement() { return document.createElement("nsp-page-header-card-editor"); }
  static getStubConfig(): Partial<NspPageHeaderConfig> { return { name: "Home" }; }

  private _low = false;
  private _narrow = false;
  private _timer?: number;
  private _ro?: ResizeObserver;
  private _fire: ((g: Gesture) => void)[] = [];
  private _g: ReturnType<typeof gestures>[] = [];

  protected watched() { return statusesOf(this._config!).map((x) => x.entity); }
  override set hass(hass: HomeAssistant) {
    const dark = this._hass?.themes?.darkMode;
    super.hass = hass;
    if (dark !== hass.themes?.darkMode) this.requestUpdate();
  }
  override getCardSize() { return 2; }
  override getGridOptions() { return { columns: 12, rows: "auto", min_columns: 6 }; }

  override connectedCallback() {
    super.connectedCallback();
    this._ro = new ResizeObserver(() => this._fit());
    this._ro.observe(this);
    this._next();
    this.requestUpdate();
  }
  override disconnectedCallback() { super.disconnectedCallback(); this._ro?.disconnect(); clearTimeout(this._timer); }
  /** Redraws as each minute turns. */
  private _next() {
    clearTimeout(this._timer);
    this._timer = window.setTimeout(() => { this.requestUpdate(); this._next(); }, 60_000 - (Date.now() % 60_000) + 50);
  }

  override updated() { this._fit(); }
  /** Statuses that don't fit beside the title go under the date. Measured from the contents alone, so it can't flip back and forth. */
  private _fit() {
    const card = this.renderRoot.querySelector<HTMLElement>("ha-card"), title = card?.querySelector<HTMLElement>(".t span"), all = [...(card?.querySelectorAll<HTMLElement>(".ss button") ?? [])];
    if (!card || !title || !card.clientWidth) return;
    const pad = getComputedStyle(card), room = card.clientWidth - parseFloat(pad.paddingLeft) - parseFloat(pad.paddingRight);
    const need = title.offsetWidth + APART + all.reduce((a, b) => a + b.scrollWidth, 0) + GAP * (all.length - 1);
    const low = all.length > 0 && need > room;
    const narrow = card.clientWidth < 300;
    if (low !== this._low || narrow !== this._narrow) { this._low = low; this._narrow = narrow; this.requestUpdate(); }
  }

  private _status(v: StatusView, i: number) {
    this._fire[i] = (g) => { if (g !== "double_tap") runAction(this, this._hass!, g === "tap" ? v.tap : v.hold, v.entity); };
    const h = (this._g[i] ??= gestures((g) => this._fire[i]?.(g), () => false)), s = this._hass!.states[v.entity];
    const icon = (v.stateIcon || !v.icon) && s && customElements.get("ha-state-icon") ? html`<ha-state-icon class="i" .hass=${this._hass} .stateObj=${s}></ha-state-icon>`
      : html`<ha-icon class="i" .icon=${v.icon || (v.kind === "battery" ? "mdi:battery" : "mdi:motion-sensor")}></ha-icon>`;
    return html`<button class=${v.tone} style=${v.colour && v.tone !== "warn" ? `color:${v.colour}` : ""} aria-label=${`${v.name}: ${v.text}`} @pointerdown=${h.down} @pointermove=${h.move} @pointerup=${h.up} @pointercancel=${h.cancel}
      @keydown=${h.key} @contextmenu=${(e: Event) => e.preventDefault()}>${icon}<span class="cut">${v.text}</span></button>`;
  }

  override render() {
    const hass = this._hass!, cfg = this._config!, all = statusViews(hass, cfg);
    return html`<ha-card class="${this._low ? "low" : ""} ${hass.themes?.darkMode === false ? "light" : ""}">
      <div class="t cut" role="heading" aria-level="1"><span>${cfg.name || "Home"}</span></div>
      ${all.length ? html`<div class="ss">${all.map((v, i) => this._status(v, i))}</div>` : nothing}
      <div class="d cut">${dateLine(Date.now(), this._narrow)}</div>
    </ha-card>`;
  }
}
