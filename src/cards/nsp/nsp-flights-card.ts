import { css, html, nothing, svg } from "lit";
import { actionFor, runAction } from "../../shared/actions";
import type { HomeAssistant } from "../../shared/types";
import { mark, servicesStyles } from "../services/parts";
import { FIGURE, NspCard, nspStyles, titleBar, titleStyles } from "./base";
import { findReceiver, flightsView, flightsWatched, type FlightsView, type NspFlightsConfig } from "./flights-logic";

/** How your ADS-B receiver is doing: aircraft now and today, the last 24 hours, its radio figures, and its feeders. */
export class NspFlightsCard extends NspCard<NspFlightsConfig> {
  static override styles = [nspStyles, servicesStyles, titleStyles, css`
    ha-card { padding: 0 var(--pad); cursor: pointer; font-variant-numeric: tabular-nums; }
    .ttl { margin: 0; }
    .ttl span { display: flex; align-items: center; gap: 4px; align-self: center; }
    .ttl .mark { margin: 0; }
    .cols, .side { display: flex; flex-direction: column; min-width: 0; }
    .two { display: grid; grid-template-columns: 1fr 1fr; gap: 0 16px; padding: 14px 0 12px; }
    .fig { font-size: ${FIGURE}; font-weight: 300; line-height: 1; letter-spacing: -.5px; }
    .l { margin-top: 6px; font-size: 13px; color: var(--quiet); }
    .day { display: grid; grid-template-columns: 1fr auto; gap: 6px 0; padding-bottom: 12px; font-size: 13px; color: var(--quiet); }
    .day svg { grid-column: 1 / -1; display: block; width: 100%; height: 48px; }
    .day rect { fill: var(--track); }
    .day rect.now { fill: var(--ink); }
    .day line { stroke: var(--line); }
    .ex { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; padding: 12px 0; border-top: 1px solid var(--line); }
    .ex .v { font-size: 21px; font-weight: 300; line-height: 1.1; white-space: nowrap; }
    .ex .v small { margin-left: 3px; font-size: 13px; font-weight: 400; color: var(--quiet); }
    .ex .l { margin-top: 4px; }
    .ln { height: 44px; display: flex; align-items: center; gap: 8px; border-top: 1px solid var(--line); font-size: 15px; white-space: nowrap; }
    .ln .n { flex: 1; min-width: 0; }
    .ln .x { flex: none; color: var(--soft); }
    .old .two, .old .ex { opacity: .4; }
    @container card (max-width: 299px) { .day > span + span, .ttl .up { display: none; } .ln { font-size: 13px; } .two { grid-template-columns: 2fr 3fr; gap: 0 12px; } }
    @container card (max-width: 349px) {
      .ex { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .ln { height: auto; min-height: 44px; flex-wrap: wrap; gap: 0 6px; padding: 6px 0; align-content: center; }
      .ln .n { flex: 1 0 60%; }
      .ln .x { flex-basis: 100%; box-sizing: border-box; padding-left: 28px; }
    }
    /* Wide: the radio's figures and the feeders beside the counts and graph. */
    @container card (min-width: 640px) {
      .cols { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 0 32px; }
      .side .ex { border-top: 0; }
      .day svg { height: 64px; }
    }
  `];

  static getConfigElement() { return document.createElement("nsp-flights-card-editor"); }
  static getStubConfig(hass?: HomeAssistant): Partial<NspFlightsConfig> { return { entity: findReceiver(hass) ?? "sensor.ads_b_receiver_aircraft" }; }

  private _tick?: number;

  override setConfig(config: NspFlightsConfig) {
    if (!config?.entity) throw new Error("Choose your receiver's sensor (entity)");
    super.setConfig(config);
  }
  protected watched(hass: HomeAssistant) { return flightsWatched(hass, this._config!); }
  override getCardSize() { return 7; }

  override connectedCallback() {
    super.connectedCallback();
    // A receiver that stops sends nothing, so look at the time now and then.
    this._tick = window.setInterval(() => this.requestUpdate(), 60_000);
  }
  override disconnectedCallback() { super.disconnectedCallback(); clearInterval(this._tick); }

  private _tap() { runAction(this, this._hass!, actionFor(this._config!, "tap"), this._config!.entity); }

  /** One bar an hour, ending with the hour under way. */
  private _day(v: FlightsView) {
    const top = Math.max(1, ...v.hours.map((n) => n ?? 0)), n = v.hours.length, w = 100 / n;
    return html`<div class="day"><span class="cut">Aircraft an hour, last 24 hours</span><span>Peak ${top}</span>
      <svg viewBox="0 0 100 44" preserveAspectRatio="none" role="img" aria-label=${`Aircraft an hour over the last 24 hours, up to ${top}`}>
        <line x1="0" x2="100" y1="43.5" y2="43.5" vector-effect="non-scaling-stroke"></line>
        ${v.hours.map((c, i) => { const h = c ? Math.max(2, (c / top) * 43) : 0; return h ? svg`<rect class=${i === n - 1 ? "now" : ""} x=${(i * w + w * 0.12).toFixed(2)} width=${(w * 0.76).toFixed(2)} y=${(43 - h).toFixed(1)} height=${h.toFixed(1)}></rect>` : nothing; })}
      </svg></div>`;
  }

  override render() {
    const cfg = this._config!, hass = this._hass!, s = hass.states[cfg.entity];
    if (!s) return html`<ha-card><div class="empty">${cfg.entity} wasn't found. It comes from the HomeLab integration: add your ADS-B receiver there, then choose its Aircraft sensor.</div></ha-card>`;
    const v = flightsView(hass, cfg, Date.now());
    const off = v.stale ? `No data for ${v.stale}` : v.heard === undefined ? "Not answering" : "";
    return html`<ha-card class=${off ? "old" : ""} role="button" tabindex="0" @click=${() => this._tap()} @keydown=${(e: KeyboardEvent) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); this._tap(); } }}>
      ${titleBar(cfg.name ?? "ADS-B receiver", html`${off || html`<i class="up">${v.running ? `Up ${v.running}` : "Receiving"}</i>`}${mark(off ? "down" : "up")}`, off ? "bad" : "")}
      <div class="cols"><div class="side">
        <div class="two"><div><div class="fig">${v.heard ?? "–"}</div><div class="l cut">Seen now</div></div>
          <div><div class="fig">${v.seen ?? "–"}</div><div class="l cut">Seen today</div></div></div>
        ${cfg.graph !== false && v.hours.some((n) => n) ? this._day(v) : nothing}
      </div><div class="side">
        ${v.stats.length && !off ? html`<div class="ex">${v.stats.map((x) => html`<div><div class="v cut">${x.value}${x.unit ? html`<small>${x.unit}</small>` : nothing}</div><div class="l cut" title=${x.who}>${x.label}</div></div>`)}</div>` : nothing}
        ${off ? nothing : v.alerts.map((x) => html`<div class="ln bad"><span class="n cut">${x}</span></div>`)}
        ${v.lines.map((x) => html`<div class="ln">${mark(x.health)}<span class="n cut">${x.name}</span><span class="x ${x.health === "down" ? "bad" : ""}">${x.text}</span></div>`)}
      </div></div>
    </ha-card>`;
  }
}
