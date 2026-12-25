import { css, html, nothing, svg } from "lit";
import { state } from "lit/decorators.js";
import { actionFor, gestures, hasAction, runAction } from "../../shared/actions";
import { bucket, fetchStatistics, graphPath, graphRange, subscribeHistory, type Sample } from "../../shared/history";
import { figure } from "../../shared/tile";
import type { HomeAssistant } from "../../shared/types";
import { observeSize } from "../../shared/util";
import { FIGURE, NspCard, nspStyles } from "./base";
import { layoutOf, nspEntityView, nspEntityWatched, type NspEntityConfig, type NspEntityView } from "./entity-logic";

const BUCKETS = 48;
let ids = 0;

/**
 * One reading in the NSP style: a row (one slot), a tile with a graph (two slots) or a half tile. The bar, graph and
 * secondary readings are each optional. The bar slides to a new reading and the graph's end dot moves, once per change.
 */
export class NspEntityCard extends NspCard<NspEntityConfig> {
  static override styles = [nspStyles, css`
    ha-card { cursor: pointer; }
    ha-card.tile { min-height: 216px; }
    .ic { flex: none; display: flex; }
    .ic ha-icon, .ic ha-state-icon { --mdc-icon-size: var(--isz, 26px); }
    .nm { font-weight: 500; }
    .fig { font-weight: 300; letter-spacing: -.5px; white-space: nowrap; }
    .fig .unit { font-size: 15px; color: var(--quiet); margin-left: 4px; letter-spacing: 0; font-weight: 400; }
    .sec { display: flex; gap: 14px; font-size: 13px; color: var(--quiet); white-space: nowrap; overflow: hidden; }
    .sec b { color: #d6d6d8; font-weight: 500; }
    .off .fig { color: var(--quiet); }

    /* Row: one slot */
    .row { flex-direction: row; align-items: center; gap: 16px; padding: 0 var(--pad); }
    .row .txt { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 6px; }
    .row .fig { font-size: 36px; }
    /* A reading that doesn't fit is left out whole, not cut through. */
    .row .sec { flex-wrap: wrap; height: 1.2em; }
    .row.hasbar { padding-bottom: 14px; }
    .row .bar { position: absolute; left: var(--pad); right: var(--pad); bottom: 14px; }

    /* Tile: two slots */
    .tile { padding-top: 18px; }
    .tile .hd { display: flex; align-items: center; gap: 10px; padding: 0 var(--pad); --isz: 22px; }
    .tile .hd .nm { flex: 1; min-width: 0; }
    .tile .hrs { font-size: 13px; color: var(--quiet); }
    .tile .mid { display: flex; align-items: flex-start; gap: 12px; padding: 10px var(--pad) 0; }
    .tile .fig { font-size: ${FIGURE}; letter-spacing: -1px; flex: 1; }
    .tile .sec { flex-direction: column; gap: 6px; align-items: flex-end; padding-top: 14px; }
    .tile .bar { margin: 12px var(--pad) 0; }
    .tile .g { flex: 1; min-height: 60px; margin-top: 8px; }
    .tile.nog { justify-content: flex-start; }
    .tile.nog .bar { margin-top: auto; margin-bottom: 20px; }
    @container card (max-width: 299px) { .tile .sec { display: none; } }

    /* Half: one slot, half width */
    .half { padding: 14px var(--pad) 12px; --isz: 18px; }
    .half .hd { display: flex; align-items: center; gap: 8px; }
    .half .hd .nm { font-size: 15px; color: #d6d6d8; }
    .half .mid { display: flex; align-items: center; gap: 10px; margin-top: 6px; min-height: 36px; }
    .half .fig { font-size: 28px; flex: 1; }
    .half .fig .unit { margin-left: 3px; }
    .half .g { width: 46%; height: 36px; flex: none; }
    .half .sec { margin-top: auto; }
    .half .side { font-size: 13px; color: var(--quiet); }
    .half .bar { margin-top: auto; padding-bottom: 4px; }

    /* Bars */
    .bar { position: relative; }
    .zn { position: absolute; top: 0; bottom: 0; background: repeating-linear-gradient(135deg, rgba(20,20,21,.75) 0 2px, transparent 2px 4.5px); pointer-events: none; }
    .mk { position: absolute; top: -4px; width: 2px; height: 12px; margin-left: -1px; border-radius: 1px; background: var(--m); transition: left .6s ease-out; }
    .segs .mk { top: -4px; height: 14px; }
    .segs .zn { height: 6px; }
    .dot .zn { top: 6px; bottom: auto; height: 2px; }
    .dot .mk { top: 1px; height: 12px; }
    .line { height: 4px; }
    .line .tr { position: relative; height: 100%; border-radius: 2px; background: var(--track); overflow: hidden; }
    .line i { display: block; height: 100%; border-radius: 2px; background: var(--c); transition: width .6s ease-out; }
    .segs { display: flex; gap: 3px; }
    .segs i { flex: 1; height: 6px; border-radius: 1.5px; background-color: #3a3a3c; transition: background-color .3s; }
    .segs i.on { background-color: var(--c); }
    .dot { position: relative; height: 14px; }
    .dot::before { content: ""; position: absolute; top: 6px; left: 0; right: 0; height: 2px; border-radius: 1px; background: var(--track); }
    .dot .tk { position: absolute; top: 2px; width: 1.5px; height: 10px; margin-left: -.75px; background: var(--quiet); }
    .dot .kn { position: absolute; top: 2px; width: 10px; height: 10px; margin-left: -5px; border-radius: 5px; background: var(--c); transition: left .6s ease-out; }

    /* Graph */
    .g { position: relative; }
    .g svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
    .g .end { position: absolute; width: 6px; height: 6px; margin: -3px 0 0 -3px; border-radius: 3px; background: var(--c); transition: top .6s ease-out; }
    @media (prefers-reduced-motion: reduce) { .line i, .segs i, .dot .kn, .g .end, .mk { transition: none; } }
  `];

  static getConfigElement() { return document.createElement("nsp-entity-card-editor"); }
  static getStubConfig(hass: HomeAssistant) {
    const entity = Object.keys(hass.states).find((e) => e.startsWith("sensor.") && !Number.isNaN(Number(hass.states[e].state))) ?? "sensor.temperature";
    return { entity, bar: "line" };
  }

  @state() private _samples: Sample[] = [];
  /** Under 300 px wide: a row has no room for its readings, so it is drawn as a half tile. */
  @state() private _narrow = false;
  private _unsize?: () => void;
  private _subKey = "";
  private _unsub?: () => void;
  private _timer?: number;
  private _id = ++ids;
  private _g = gestures((g) => this._act(g), () => hasAction(this._config!, "double_tap"));

  override setConfig(config: NspEntityConfig) {
    if (!config?.entity) throw new Error("Pick an entity");
    super.setConfig(config);
  }
  protected watched() { return nspEntityWatched(this._config!); }
  /** The settings as drawn at this width. */
  private get _drawn(): NspEntityConfig { const c = this._config!; return this._narrow && layoutOf(c) === "row" ? { ...c, layout: "half", graph: false } : c; }
  override getGridOptions() {
    const half = layoutOf(this._config ?? { type: "", entity: "" }) === "half";
    return { columns: half ? 6 : 12, rows: "auto", min_columns: half ? 4 : 6, min_rows: 2 };
  }
  override getCardSize() { return layoutOf(this._config!) === "tile" ? 4 : 2; }
  override connectedCallback() {
    super.connectedCallback();
    this._subKey = "";
    this._unsize = observeSize(this, (w) => { if (w) this._narrow = w < 300; });
  }
  override disconnectedCallback() { super.disconnectedCallback(); this._unsize?.(); this._stop(); }

  private _stop() { this._unsub?.(); this._unsub = undefined; clearInterval(this._timer); this._timer = undefined; this._subKey = ""; }

  /** History while a graph is shown: live up to a day, hourly statistics beyond (refreshed every ten minutes). */
  override willUpdate() {
    const hass = this._hass!, cfg = this._config!, g = nspEntityView(hass, this._drawn).graph;
    const statistics = !!g && g.hours > 24 && !!hass.states[cfg.entity]?.attributes.state_class;
    const key = g ? `${cfg.entity}|${g.hours}|${statistics}` : "";
    if (key === this._subKey || !this.isConnected) return;
    this._stop();
    this._subKey = key;
    this._samples = [];
    if (!g) return;
    const since = () => Date.now() - g.hours * 3600_000;
    const live = () => { this._unsub = subscribeHistory(hass, [cfg.entity], since(), (d) => { if (this._subKey === key) this._samples = [...(d[cfg.entity] ?? [])]; }); };
    if (!statistics) { live(); return; }
    const load = () => fetchStatistics(this._hass ?? hass, cfg.entity, since()).then((s) => {
      if (this._subKey !== key) return;
      if (s.length) { this._samples = s; return; }
      clearInterval(this._timer); this._timer = undefined;
      if (!this._unsub) live();
    }, () => { if (this._subKey === key && !this._unsub) { clearInterval(this._timer); this._timer = undefined; live(); } });
    load();
    this._timer = window.setInterval(load, 10 * 60_000);
  }

  private _act(g: "tap" | "hold" | "double_tap") {
    runAction(this, this._hass!, actionFor(this._config!, g, "more-info"), this._config!.entity);
  }

  private _icon(v: NspEntityView) {
    const s = this._hass!.states[this._config!.entity];
    const el = v.stateIcon && s && customElements.get("ha-state-icon")
      ? html`<ha-state-icon .hass=${this._hass} .stateObj=${s}></ha-state-icon>` : html`<ha-icon .icon=${v.icon}></ha-icon>`;
    return html`<span class="ic" style=${`color:${v.available ? v.colour : "var(--quiet)"}`}>${el}</span>`;
  }

  private _bar(v: NspEntityView) {
    const b = v.bar;
    if (!b) return nothing;
    const pct = (f: number) => `${(f * 100).toFixed(1)}%`;
    const zones = b.zones.map((z) => html`<span class="zn" style=${`left:${pct(z.from)};width:${pct(z.to - z.from)}`}></span>`);
    const marks = b.markers.map((m) => html`<span class="mk" style=${`left:${pct(m.frac)};--m:${m.colour}`} title=${m.name ?? ""}></span>`);
    if (b.style === "segments") {
      const on = Math.round(b.frac * 10);
      return html`<div class="bar segs">${Array.from({ length: 10 }, (_, i) => html`<i class=${i < on ? "on" : ""}></i>`)}${zones}${marks}</div>`;
    }
    if (b.style === "dot")
      return html`<div class="bar dot">${zones}${b.target !== undefined ? html`<span class="tk" style=${`left:${pct(b.target)}`}></span>` : nothing}${marks}<span class="kn" style=${`left:${pct(b.frac)}`}></span></div>`;
    return html`<div class="bar line"><div class="tr"><i style=${`width:${pct(b.frac)}`}></i>${zones}</div>${marks}</div>`;
  }

  private _graph(v: NspEntityView) {
    // Nothing until history arrives, so the graph doesn't start as a flat line.
    if (!v.graph || !this._samples.length) return v.graph ? html`<div class="g"></div>` : nothing;
    const now = Date.now(), start = now - v.graph.hours * 3600_000;
    const samples = v.num === undefined ? this._samples : [...this._samples, { t: now - 1, v: v.num }];
    const values = bucket(samples, start, now, BUCKETS);
    const cfg = this._config!;
    const [lo, hi] = graphRange(values, v.graph.scale, cfg.min, cfg.max);
    const p = graphPath(values, hi, lo);
    if (!p) return html`<div class="g"></div>`;
    const last = values[values.length - 1] ?? v.num ?? lo;
    const y = (56 - Math.min(Math.max((last - lo) / (hi - lo || 1), 0), 1) * 48) / 60;
    const gid = `ng${this._id}`;
    return html`<div class="g">
      <svg viewBox="0 0 100 60" preserveAspectRatio="none" aria-hidden="true">
        <defs><linearGradient id=${gid} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color=${v.colour} stop-opacity=".28"/><stop offset="1" stop-color=${v.colour} stop-opacity="0"/></linearGradient></defs>
        ${svg`<path d=${p.area} fill=${`url(#${gid})`}/><path d=${p.line} fill="none" stroke=${v.colour} stroke-width="1.6" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>`}
      </svg>
      <span class="end" style=${`left:calc(100% - 4px);top:${(y * 100).toFixed(1)}%`}></span>
    </div>`;
  }

  private _sec(v: NspEntityView) {
    return v.secondary.length
      ? html`<div class="sec">${v.secondary.map((x) => html`<span>${x.name} <b>${x.value}${x.unit && x.unit !== "%" && !x.unit.startsWith("°") ? " " : ""}${x.unit}</b></span>`)}</div>`
      : nothing;
  }

  override render() {
    const v = nspEntityView(this._hass!, this._drawn), cfg = this._config!;
    const cls = `${v.layout} ${v.available ? "" : "off"} ${v.bar ? "hasbar" : ""} ${v.graph ? "" : "nog"}`;
    const hours = v.graph ? (v.graph.hours % 24 === 0 ? `${v.graph.hours / 24 === 1 ? 24 : v.graph.hours / 24} ${v.graph.hours === 24 ? "h" : "d"}` : `${v.graph.hours} h`) : "";
    const body = v.layout === "row" ? html`
        ${this._icon(v)}
        <div class="txt"><span class="nm cut">${v.name}</span>${this._sec(v)}</div>
        ${figure(v.value, v.unit)}
        ${this._bar(v)}`
      : v.layout === "tile" ? html`
        <div class="hd">${this._icon(v)}<span class="nm cut">${v.name}</span>${hours ? html`<span class="hrs">${hours}</span>` : nothing}</div>
        <div class="mid">${figure(v.value, v.unit)}${this._sec(v)}</div>
        ${this._bar(v)}
        ${this._graph(v)}`
      : html`
        <div class="hd">${this._icon(v)}<span class="nm cut">${v.name}</span></div>
        <div class="mid">${figure(v.value, v.unit)}${v.graph ? this._graph(v) : v.bar && v.secondary[0] ? html`<span class="side">${v.secondary[0].value}${v.secondary[0].unit ? ` ${v.secondary[0].unit}` : ""}</span>` : nothing}</div>
        ${v.bar ? this._bar(v) : this._sec(v)}`;
    return html`<ha-card class=${cls} style=${`--c:${v.colour}`} role="button" tabindex="0" aria-label=${`${v.name}: ${v.value} ${v.unit}`}
      @pointerdown=${this._g.down} @pointermove=${this._g.move} @pointerup=${this._g.up} @pointercancel=${this._g.cancel} @pointerleave=${this._g.cancel}
      @contextmenu=${(e: Event) => e.preventDefault()} @keydown=${(e: KeyboardEvent) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); this._act("tap"); } }}
      data-entity=${cfg.entity}>${body}</ha-card>`;
  }
}
