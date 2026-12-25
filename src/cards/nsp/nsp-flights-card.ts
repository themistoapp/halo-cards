import { css, html, nothing, svg } from "lit";
import { actionFor, runAction } from "../../shared/actions";
import type { HomeAssistant } from "../../shared/types";
import { mark, servicesStyles } from "../services/parts";
import { NspCard, nspStyles, titleBar, titleStyles } from "./base";
import { findReceiver, flightsView, flightsWatched, type FlightsView, type NspFlightsConfig } from "./flights-logic";

const R = 62;

/** What your ADS-B receiver hears: aircraft now and today, a radar, the last 24 hours, and the nearest few. */
export class NspFlightsCard extends NspCard<NspFlightsConfig> {
  static override styles = [nspStyles, servicesStyles, titleStyles, css`
    ha-card { padding: 0 var(--pad) 6px; gap: 12px; justify-content: space-between; cursor: pointer; font-variant-numeric: tabular-nums; }
    .hd { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
    .ttl { margin: 0; }
    .gone { margin-top: 8px; font-size: 15px; }
    @container card (min-width: 300px) { .gone { display: none; } }
    .big { font-size: 56px; line-height: 58px; font-weight: 300; letter-spacing: -1px; white-space: nowrap; }
    .big small { font-size: 15px; font-weight: 400; letter-spacing: 0; color: var(--soft); }
    .st { display: flex; flex-wrap: wrap; gap: 2px 16px; margin-top: 8px; font-size: 15px; line-height: 20px; color: var(--soft); }
    .st b { font-weight: 500; color: var(--ink); }
    .radar { flex: none; width: 108px; height: 108px; overflow: visible; }
    .radar circle, .radar path.x { fill: none; stroke: #39393b; stroke-width: 1; }
    .radar .me { fill: var(--soft); stroke: none; }
    .radar .b { fill: var(--good); }
    .radar text { fill: var(--soft); font-size: 16.9px; text-anchor: middle; }
    .main { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
    .cols { display: flex; flex-direction: column; gap: 12px; }
    .old .big, .old .radar, .old .list { opacity: .4; }
    .r { height: 44px; display: flex; align-items: center; gap: 10px; border-top: 1px solid var(--line); font-size: 15px; white-space: nowrap; }
    .r .n { flex: none; min-width: 82px; font-size: 15px; font-weight: 500; }
    .r .t { flex: 1; min-width: 0; color: var(--soft); }
    .r .a svg { display: inline-block; width: 12px; height: 12px; margin-right: 4px; fill: none; stroke: var(--soft); stroke-width: 2.6; stroke-linecap: round; stroke-linejoin: round; }
    .r .w { flex: none; width: 78px; text-align: right; }
    .day { display: grid; grid-template-columns: 1fr auto; gap: 6px 0; font-size: 13px; color: var(--soft); }
    .day svg { grid-column: 1 / -1; display: block; width: 100%; height: 44px; }
    .day rect { fill: var(--good); }
    .day rect.now { opacity: .55; }
    .day line { stroke: #39393b; }
    .ex { display: grid; grid-template-columns: 1fr 1fr; gap: 0 20px; }
    .ex div { height: 34px; display: flex; align-items: center; justify-content: space-between; gap: 8px; border-top: 1px solid var(--line); font-size: 15px; color: var(--soft); white-space: nowrap; }
    .ex b { font-weight: 500; color: var(--ink); min-width: 0; }
    .ex .wide { grid-column: 1 / -1; }
    .ex i { font-style: normal; font-weight: 400; font-size: 13px; color: var(--soft); margin-left: 6px; }
    .none { padding: 12px 0; border-top: 1px solid var(--line); color: var(--soft); font-size: 15px; }
    .sv { display: flex; flex-wrap: wrap; gap: 0 18px; border-top: 1px solid var(--line); padding: 8px 0 4px; font-size: 15px; }
    .sv span { display: flex; align-items: center; gap: 4px; }
    /* Narrow: no radar, and each aircraft is its name and where it is. */
    @container card (max-width: 299px) {
      .radar, .r .t:not(.bad), .r .a, .day > span + span { display: none; }
      .st { flex-direction: column; }
      .day, .ex { grid-template-columns: minmax(0, 1fr); }
      .r { justify-content: space-between; }
      .r .n { min-width: 0; }
      .r .w { width: auto; }
    }
    /* No room for the aircraft type beside the height. */
    @container card (max-width: 379px) { .r .t:not(.bad) { visibility: hidden; } .big small { display: block; line-height: 20px; } }
    @container card (min-width: 640px) and (max-width: 719px) { .r .t:not(.bad) { visibility: hidden; } }
    /* Wide: the list beside the figures and graph. */
    @container card (min-width: 640px) {
      .cols { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 0 32px; padding-bottom: 8px; }
      .cols .r:first-child, .cols .none { border-top: 0; }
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
  override getCardSize() { return 8; }

  override connectedCallback() {
    super.connectedCallback();
    // A receiver that stops sends nothing, so look at the time now and then.
    this._tick = window.setInterval(() => this.requestUpdate(), 60_000);
  }
  override disconnectedCallback() { super.disconnectedCallback(); clearInterval(this._tick); }

  private _tap() { runAction(this, this._hass!, actionFor(this._config!, "tap"), this._config!.entity); }

  private _radar(v: FlightsView) {
    return html`<svg class="radar" viewBox="-70 -70 140 140" role="img" aria-label=${`Radar out to ${v.ring}, ${v.blips.length} aircraft`}>
      <circle r=${R}></circle><circle r=${R / 2}></circle><path class="x" d="M0 ${-R}V${R}M${-R} 0H${R}"></path><circle class="me" r="2.5"></circle>
      ${v.blips.map((b) => b.turn === undefined
        ? svg`<circle class="b" style="stroke:none;fill:var(--good)" cx=${(b.x * R).toFixed(1)} cy=${(b.y * R).toFixed(1)} r="2.5"></circle>`
        : svg`<path class="b" d="M0 -5L3.6 4L0 2.2L-3.6 4Z" transform=${`translate(${(b.x * R).toFixed(1)} ${(b.y * R).toFixed(1)}) rotate(${b.turn})`}></path>`)}
      <text y=${R + 4} style="paint-order:stroke;stroke:var(--card);stroke-width:5px">${v.ring}</text>
    </svg>`;
  }

  /** One bar an hour, ending with the hour under way. */
  private _day(v: FlightsView) {
    const top = Math.max(1, ...v.hours.map((n) => n ?? 0)), n = v.hours.length, w = 100 / n;
    return html`<div class="day"><span>Aircraft an hour, last 24 hours</span><span>Peak ${top}</span>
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
    const arrow = (d: string) => (d ? html`<svg viewBox="0 0 24 24" aria-label=${d === "up" ? "climbing" : "descending"}>${d === "up" ? svg`<path d="M12 21V4M5 11l7-7 7 7"/>` : svg`<path d="M12 3v17M5 13l7 7 7-7"/>`}</svg>` : nothing);
    const stat = (label: string, value?: string) => (value ? html`<span>${label} <b>${value}</b></span>` : nothing);
    return html`<ha-card class=${v.stale || v.heard === undefined ? "old" : ""} role="button" tabindex="0" @click=${() => this._tap()} @keydown=${(e: KeyboardEvent) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); this._tap(); } }}>
      ${titleBar(cfg.name ?? "ADS-B receiver", off || (v.heard ? `${v.located} of ${v.heard} located` : ""), off ? "bad wide" : "wide")}
      <div class="cols"><div class="main"><div class="hd">
        <div style="min-width:0">
          <div class="big">${v.heard ?? "–"}<small> aircraft now</small></div>
          ${off ? html`<div class="bad gone">${off}</div>`
            : html`<div class="st">${stat("Seen today", v.seen)}${v.far ? html`<span>Furthest <b>${v.far.text}</b> ${v.far.who}</span>` : stat("Range", v.range)}</div>`}
        </div>
        ${cfg.radar === false || v.heard === undefined ? nothing : this._radar(v)}
      </div>
      ${cfg.graph !== false && v.hours.some((n) => n) ? this._day(v) : nothing}
      ${v.extras.length ? html`<div class="ex">${v.extras.map((x) => html`<div class=${x.who || x.value.length > 9 ? "wide" : ""}>${x.label}<b class="cut">${x.value}${x.who ? html`<i>${x.who}</i>` : nothing}</b></div>`)}</div>` : nothing}</div>
      ${(cfg.count ?? 4) < 1 || v.heard === undefined ? nothing : v.planes.length ? html`<div class="list">${v.planes.map((p) => html`<div class="r">
          <span class="n ${p.alert ? "bad" : ""}">${p.name}</span><span class="t cut ${p.alert ? "bad" : ""}">${p.alert || p.type}</span>
          <span class="a">${arrow(p.dir)}${p.alt}</span><span class="w">${p.where}</span></div>`)}</div>`
        : html`<div class="none">${v.heard ? "No positions yet. Distances need the receiver's location set." : "Nothing in range"}</div>`}</div>
      ${v.services.length ? html`<div class="sv">${v.services.map((x) => html`<span class=${x.health === "down" ? "bad" : ""}>${x.name}${mark(x.health)}</span>`)}</div>` : nothing}
    </ha-card>`;
  }
}
