import { css, html, nothing, svg } from "lit";
import { fmtDate, fmtNum } from "../../shared/format";
import type { HomeAssistant } from "../../shared/types";
import { NspCard, nspStyles, titleBar, titleStyles } from "./base";
import { statusView } from "./nsp-status";
import { amount, arrivedText, average, colourOf, currencySign, dayName, daysOf, findMeter, guessMeter, loadUsage, money, niceMax, reachText, startOfDay, total, type Meter, type NspUsageConfig, type Usage } from "./usage-logic";

const REFRESH = 10 * 60_000, RETRY = 60_000, STORE = "nsp-usage-card-unit";

/** Daily gas use, or any other meter's, in units or money: the partner of the EDF usage card. */
export class NspUsageCard extends NspCard<NspUsageConfig> {
  static override styles = [nspStyles, titleStyles, css`
    ha-card { font-variant-numeric: tabular-nums; }
    .in { flex: 1; min-height: 0; overflow: hidden; box-sizing: border-box; padding: 14px var(--pad) 12px; display: flex; flex-direction: column; justify-content: space-between; gap: 10px; }
    .stats { display: flex; gap: 8px; }
    .stats > div { flex: 1; min-width: 0; }
    .stats > div:first-child { flex: 1.3; }
    .lab { font-size: 15px; line-height: 18px; color: var(--soft); }
    .big { font-size: 26px; line-height: 44px; font-weight: 300; letter-spacing: -.5px; white-space: nowrap; }
    .stats > div:first-child .big { font-size: 40px; }
    .big small { margin-left: 4px; font-size: 15px; line-height: 1; font-weight: 400; letter-spacing: 0; color: var(--quiet); }
    .in > svg { flex: none; overflow: visible; }
    .note { font-size: 13px; line-height: 16px; color: var(--quiet); white-space: nowrap; }
    .grid { stroke: var(--line); }
    .avg { stroke: var(--soft); stroke-dasharray: 3 4; }
    text { fill: var(--quiet); font-size: 13px; }
    text.on { fill: var(--ink); font-weight: 500; }
    .day { cursor: pointer; -webkit-tap-highlight-color: transparent; }
    .hit { fill: transparent; }
    .sel .hit { fill: #262628; }
    .part { opacity: .45; }
    .fixed { fill: var(--quiet); }
    .ft { flex: none; height: 60px; box-sizing: border-box; display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 0 var(--pad); border-top: 1px solid var(--line); }
    .seg { display: flex; border-radius: 18px; background: var(--line); }
    .seg button { position: relative; height: 36px; padding: 0 16px; border-radius: 18px; font-size: 15px; color: var(--soft); }
    .seg button::after { content: ""; position: absolute; inset: -4px 0; }
    .seg button[aria-pressed="true"] { background: var(--track); color: var(--ink); }
    .key { display: flex; justify-content: center; gap: 16px; font-size: 13px; color: var(--quiet); }
    .key span { display: flex; align-items: center; gap: 6px; }
    .key b { width: 10px; height: 10px; border-radius: 2px; }
    .key i { width: 14px; border-top: 1px dashed var(--soft); }
    @container card (max-width: 349px) { .big { font-size: 21px; } .stats > div:first-child .big { font-size: 34px; } .big small { margin-left: 2px; font-size: 13px; } }
    @container card (max-width: 299px) {
      .stats > div:first-child .big { font-size: 40px; }
      .stats { flex-wrap: wrap; }
      .stats > div:first-child { flex: 1 0 100%; }
      .stats > div + div .big { font-size: 21px; line-height: 30px; }
      .ft { height: auto; flex-direction: column-reverse; align-items: stretch; padding: 10px var(--pad) 12px; }
      .seg button { flex: 1; }
    }
  `];

  static getConfigElement() { return document.createElement("nsp-usage-card-editor"); }
  static getStubConfig(hass?: HomeAssistant): Partial<NspUsageConfig> { if (hass && Object.values(hass.states).some((s) => s.attributes.use_statistic)) return {}; const m = hass && guessMeter(hass); return m ? { entity: m.use, ...(m.cost ? { cost: m.cost } : {}) } : {}; }

  private _meter?: Meter;
  private _data?: Usage;
  private _state: "loading" | "ready" | "none" | "empty" | "error" = "loading";
  private _money = false;
  private _sel?: number;
  private _w = 0;
  private _chart = 138;
  private _run = 0;
  private _timer?: number;
  private _ro?: ResizeObserver;

  protected watched() { return this._meter ? [this._meter.entity ?? this._meter.use] : []; }

  override setConfig(config: NspUsageConfig) {
    super.setConfig(config);
    let saved: string | null = null;
    try { saved = localStorage.getItem(STORE); } catch { /* private mode */ }
    this._money = (saved ?? config.unit) === "cost";
    this._sel = undefined;
    if (this._hass) void this._load();
  }
  override set hass(hass: HomeAssistant) { const first = !this._hass; super.hass = hass; if (first && this._config) void this._load(); }

  override getCardSize() { return 6; }
  override getGridOptions() { return { columns: 12, rows: "auto", min_columns: 6, min_rows: 6 }; }

  override connectedCallback() {
    super.connectedCallback();
    this._ro = new ResizeObserver(() => { if (this.clientWidth !== this._w) { this._w = this.clientWidth; this._chart = 138; this.requestUpdate(); } });
    this._ro.observe(this);
    if (this._hass && this._config) void this._load();
  }
  override disconnectedCallback() { super.disconnectedCallback(); this._ro?.disconnect(); clearTimeout(this._timer); this._run++; }

  private async _load() {
    clearTimeout(this._timer);
    const run = ++this._run, hass = this._hass!, cfg = this._config!;
    try {
      const meter = await findMeter(hass, cfg);
      const data = meter && await loadUsage(hass, meter, daysOf(cfg), Date.now());
      if (run !== this._run) return;
      this._meter = meter; this._data = data;
      this._state = !meter ? "none" : data ? "ready" : "empty";
    } catch {
      if (run !== this._run) return;
      // Keep what is already on show; Home Assistant may only be restarting.
      if (!this._data) this._state = "error";
    }
    this.requestUpdate();
    if (this.isConnected) this._timer = window.setTimeout(() => void this._load(), this._state === "ready" ? REFRESH : RETRY);
  }

  private _switch(cost: boolean) {
    this._money = cost;
    try { localStorage.setItem(STORE, cost ? "cost" : "use"); } catch { /* private mode */ }
    this.requestUpdate();
  }

  /** A card set to fewer rows than it needs gets a shorter chart. */
  override updated() {
    const box = this.renderRoot.querySelector(".in");
    if (!box || this._state !== "ready") return;
    const over = box.scrollHeight - box.clientHeight;
    if (over > 0 && this._chart > 84) { this._chart = Math.max(this._chart - over, 84); this.requestUpdate(); }
  }

  private _status() {
    const s = this._hass!.states[this._meter?.entity ?? this._meter?.use ?? ""];
    if (!s) return "";
    // A dated meter has no figure for today until today's first reading comes in.
    const down = s.state === "unavailable" || (s.state === "unknown" && !s.attributes.latest);
    return statusView([{ name: down ? "No reading" : arrivedText(Date.parse(s.attributes.arrived ?? s.last_changed), Date.now(), this._w || 456), health: down ? "down" : "up" }], s.attributes.latest ? [{ label: "Latest data", value: reachText(Date.parse(s.attributes.latest)) }] : []);
  }

  private _plot(values: Map<number, number>, avg: number | undefined, sel: number, now: number) {
    const { days } = this._data!, fixed = this._money ? this._data!.standing : undefined, colour = colourOf(this._config!.colour), w = this._w || 456;
    const W = Math.max(w - (w < 300 ? 32 : 40), 140), H = this._chart, L = 38, B = 18, T = 6;
    const max = niceMax(Math.max(...days.map((d) => values.get(d) ?? 0), 0)), y = (v: number) => T + (H - T - B) * (1 - v / max);
    const slot = (W - L) / days.length, bar = Math.min(slot * 0.6, 36), sign = this._money ? currencySign(this._hass!) : "";
    // Day labels only as often as they fit, counted back from today. The chosen day always has its own.
    const numbers = days.length > 10, every = Math.ceil((numbers ? 26 : 34) / slot), chosen = days.indexOf(sel);
    const named = (i: number) => i === chosen || ((days.length - 1 - i) % every === 0 && Math.abs(i - chosen) >= every);
    return html`<svg viewBox="0 0 ${W} ${H}" width=${W} height=${H} role="img" aria-label="Daily use">
      ${[0, max / 2, max].map((v) => svg`<line class="grid" x1=${L} x2=${W} y1=${y(v)} y2=${y(v)}></line><text x=${L - 6} y=${y(v) + 4} text-anchor="end">${sign}${fmtNum(v, undefined, { max: 2 })}</text>`)}
      ${days.map((d, i) => { const v = values.get(d) ?? 0, h = Math.max(y(0) - y(v), 1), f = Math.min(y(0) - y(fixed?.get(d) ?? 0), h); return svg`<g class="day ${d === sel ? "sel" : ""}" @click=${() => { this._sel = d; this.requestUpdate(); }}>
        <rect class="hit" x=${L + slot * i} y="0" width=${slot} height=${H} rx="8"></rect>
        ${v > 0 ? svg`<rect class=${d === startOfDay(now) ? "part" : ""} x=${L + slot * i + (slot - bar) / 2} y=${y(0) - h} width=${bar} height=${h} rx="1.5" fill=${colour}></rect>${f > 0 ? svg`<rect class="fixed" x=${L + slot * i + (slot - bar) / 2} y=${y(0) - f} width=${bar} height=${f}></rect>` : nothing}` : nothing}
        ${named(i) ? svg`<text class=${d === sel ? "on" : ""} x=${L + slot * (i + 0.5)} y=${H - 4} text-anchor="middle">${fmtDate(new Date(d), numbers ? { day: "numeric" } : { weekday: "short" })}</text>` : nothing}</g>`; })}
      ${avg ? svg`<line class="avg" x1=${L} x2=${W} y1=${y(avg)} y2=${y(avg)}></line>` : nothing}
    </svg>`;
  }

  override render() {
    const cfg = this._config!, hass = this._hass!, title = titleBar(cfg.name ?? "Gas use", this._status());
    if (this._state !== "ready") return html`<ha-card>${title}<div class="empty" style="padding:24px 20px">${{
      loading: "Loading…", error: "Waiting for Home Assistant’s history…",
      none: "Choose your gas sensor, or add gas to Home Assistant’s Energy dashboard.", empty: "Home Assistant has no history for this sensor yet.",
    }[this._state]}</div></ha-card>`;
    const now = Date.now(), { days, use, cost, standing, unit } = this._data!, money_ = this._money && !!cost, values = money_ ? cost! : use;
    const sel = this._sel !== undefined && days.includes(this._sel) ? this._sel : days[days.length - 1], avg = average(days, values, now);
    const fig = (v: number | undefined) => v === undefined ? "–" : money_ ? money(hass, v) : html`${amount(v)}<small>${unit}</small>`;
    return html`<ha-card>${title}
      <div class="in">
        <div class="stats">
          <div><div class="lab">${dayName(sel, now)}</div><div class="big">${fig(values.get(sel))}</div>${money_ && standing?.get(sel) ? html`<div class="note">${money(hass, standing.get(sel)!)} standing</div>` : nothing}</div>
          <div><div class="lab">Average</div><div class="big">${fig(avg)}</div><div class="note">a full day</div></div>
          <div><div class="lab">Total</div><div class="big">${fig(total(days, values))}</div><div class="note">${days.length} days</div></div>
        </div>
        ${this._plot(values, avg, sel, now)}
      </div>
      <div class="ft">${cost ? html`<div class="seg" role="group" aria-label="Unit">
          <button aria-pressed=${!money_} @click=${() => this._switch(false)}>${unit}</button>
          <button aria-pressed=${money_} @click=${() => this._switch(true)}>${currencySign(hass)}</button></div>` : html`<span></span>`}
        <div class="key">${money_ && standing ? html`<span><b style="background:var(--quiet)"></b>Standing</span>` : html`<span><b class="part" style="background:${colourOf(cfg.colour)}"></b>So far today</span>`}<span><i></i>Average</span></div></div>
    </ha-card>`;
  }
}
