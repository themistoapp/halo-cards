import { css, html, nothing, svg } from "lit";
import { actionFor, runAction } from "../../shared/actions";
import type { HomeAssistant } from "../../shared/types";
import { servicesStyles } from "../services/parts";
import { NspCard, nspStyles } from "./base";
import { PANEL, panelLit, tailwindIndex, tailwindView, watchedBy, type BoardView, type NspTailwindConfig, type TailwindIndex } from "./tailwind-logic";

/** Your Tailwind LED boards: which are online, what each is showing, the cards in its deck, firmware and Wi-Fi, and the server's version. */
export class NspTailwindCard extends NspCard<NspTailwindConfig> {
  static override styles = [nspStyles, servicesStyles, css`
    ha-card { padding: 14px var(--pad) 0; font-variant-numeric: tabular-nums; }
    .hd { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; padding-bottom: 12px; font-size: 15px; color: var(--soft); }
    .hd b { font-size: 21px; font-weight: 500; color: var(--ink); }
    .b { width: 100%; display: flex; align-items: center; gap: 14px; padding: 12px 0; border-top: 1px solid var(--line); text-align: left; }
    /* 64 px inside: one for each of the board's own LEDs. */
    .led { flex: none; width: 70px; height: 70px; padding: 3px; box-sizing: border-box; border-radius: 6px; background: #0a0a0b; }
    .led circle { fill: #232325; }
    .led .on { fill: #ffb000; }
    img.led { object-fit: contain; }
    .tx { flex: 1; min-width: 0; }
    .nm { font-size: 21px; line-height: 26px; font-weight: 500; }
    .off .nm { color: var(--soft); }
    .ln { font-size: 15px; line-height: 21px; color: var(--soft); }
    .ln.bad { color: var(--bad); }
    .rt { flex: none; display: flex; flex-direction: column; align-items: flex-end; gap: 6px; font-size: 13px; line-height: 18px; color: var(--soft); }
    .rt b { font-size: 15px; font-weight: 500; color: var(--ink); }
    .wf { display: flex; align-items: center; gap: 7px; }
    .wf i { font-style: normal; }
    .wf rect { fill: #4b4b4d; }
    .wf .on { fill: var(--good); }
    .wf.weak .on { fill: var(--warn); }
    .ft { margin-top: auto; display: flex; justify-content: space-between; gap: 12px; padding: 11px 0 13px; border-top: 1px solid var(--line); font-size: 13px; color: var(--soft); }
    .msg { padding: 12px 0 14px; border-top: 1px solid var(--line); font-size: 15px; line-height: 21px; color: var(--soft); }
    /* Narrow: the board, its name and signal. A board that is off still says so. */
    @container card (max-width: 299px) {
      .hd { font-size: 13px; }
      .hd b, .nm { font-size: 17px; }
      .hd span { flex: none; }
      .led { width: 50px; height: 50px; }
      .b:not(.off) .ln, .rt b, .wf i { display: none; }
    }
    /* Wide: two boards side by side. */
    @container card (min-width: 640px) {
      ha-card { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); column-gap: 32px; align-content: center; }
      .hd, .ft, .msg { grid-column: 1 / -1; }
    }
  `];

  static getConfigElement() { return document.createElement("nsp-tailwind-card-editor"); }
  static getStubConfig(): Partial<NspTailwindConfig> { return {}; }

  private _ix: TailwindIndex = { boards: [] };
  private _regs: unknown[] = [];
  private _ids: string[] = [];
  private _tick?: number;
  /** Pictures that wouldn't load: the card count takes their place until there is a new one. */
  private _broken = new Map<string, string>();

  override setConfig(config: NspTailwindConfig) {
    if (config?.boards !== undefined && !Array.isArray(config.boards)) throw new Error("boards must be a list of names");
    super.setConfig(config);
    this._regs = [];
  }
  protected watched(hass: HomeAssistant) {
    // The registries only change when a device or entity does, so their identity says when to look again.
    if (!this._regs.length || this._regs[0] !== hass.entities || this._regs[1] !== hass.devices) {
      this._regs = [hass.entities, hass.devices];
      this._ix = tailwindIndex(hass, this._config!.device);
      this._ids = watchedBy(this._ix);
      this.requestUpdate();
    }
    return this._ids;
  }
  override getCardSize() { return 2 + Math.max(1, this._ix.boards.length) * 2; }

  override connectedCallback() {
    super.connectedCallback();
    // "Last seen 3 h ago" moves on by itself.
    this._tick = window.setInterval(() => this.requestUpdate(), 60_000);
  }
  override disconnectedCallback() { super.disconnectedCallback(); clearInterval(this._tick); }

  private _panel(b: BoardView) {
    if (b.picture && this._broken.get(b.id) !== b.picture)
      return html`<img class="led" src=${b.picture} alt="" @error=${() => { this._broken.set(b.id, b.picture!); this.requestUpdate(); }}>`;
    const lit = panelLit(b.cards);
    return html`<svg class="led" viewBox="0 0 ${PANEL} ${PANEL}" aria-hidden="true">${Array.from({ length: PANEL * PANEL }, (_, i) => svg`<circle class=${lit.has(i) ? "on" : ""} cx=${(i % PANEL) + 0.5} cy=${Math.floor(i / PANEL) + 0.5} r=".36"></circle>`)}</svg>`;
  }

  private _wifi(b: BoardView) {
    if (b.bars === undefined) return nothing;
    return html`<span class="wf ${b.bars === 1 ? "weak" : ""}"><svg width="20" height="14" viewBox="0 0 20 14" role="img" aria-label=${`Wi-Fi ${b.bars} of 4 bars`}>
      ${[0, 1, 2, 3].map((i) => svg`<rect class=${i < b.bars! ? "on" : ""} x=${i * 5.3} y=${10 - i * 3.2} width="3.8" height=${4 + i * 3.2} rx="1"></rect>`)}</svg><i>${b.dbm} dBm</i></span>`;
  }

  override render() {
    const cfg = this._config!, hass = this._hass!;
    this.watched(hass);
    const v = tailwindView(hass, cfg, this._ix, Date.now());
    if (!v.found) return html`<ha-card><div class="empty" style="padding-bottom:14px">No Tailwind server found. Add it in the HomeLab integration.</div></ha-card>`;
    return html`<ha-card>
      <div class="hd"><b class="cut">${cfg.name ?? "Tailwind"}</b>${v.answering ? html`<span>${v.online} of ${v.total} online</span>` : html`<span class="bad">Not answering</span>`}</div>
      ${!v.answering ? html`<div class="msg">Home Assistant can’t reach the server.</div>`
        : v.boards.length ? v.boards.map((b) => html`<button class="b ${b.online ? "" : "off"}" @click=${() => runAction(this, hass, actionFor(cfg, "tap"), b.entity)}>
            ${this._panel(b)}
            <span class="tx"><div class="nm cut">${b.name}</div><div class="ln cut ${b.tone}">${b.text}</div></span>
            ${b.online ? html`<span class="rt">${b.cards !== undefined ? html`<b>${b.cards} ${b.cards === 1 ? "card" : "cards"}</b>` : nothing}${this._wifi(b)}</span>` : nothing}
          </button>`)
        : html`<div class="msg">${this._ix.boards.length ? "None of the boards chosen were found." : "To see each board, add Tailwind’s diagnostics token in the HomeLab integration."}</div>`}
      ${cfg.server !== false && v.answering && v.version ? html`<div class="ft"><span class="cut">Server ${v.version}</span>${v.running ? html`<span style="flex:none">up ${v.running}</span>` : nothing}</div>` : nothing}
    </ha-card>`;
  }
}
