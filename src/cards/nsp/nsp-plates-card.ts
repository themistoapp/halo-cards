import { css, html } from "lit";
import { repeat } from "lit/directives/repeat.js";
import { actionFor, runAction } from "../../shared/actions";
import type { HassEntity, HomeAssistant } from "../../shared/types";
import { NspCard, nameOf, nspStyles } from "./base";
import { plateAgo, plateEntities, plateHit, plateRows, type NspPlatesConfig, type PlateHit } from "./logic";

const ROW = 34, HEAD = 36, PAD = 10;
type HistRow = { s?: string; a?: Record<string, unknown>; lu?: number; lc?: number };

/** The last few number plates UniFi Protect read, newest first. Plates you've named show on yellow, like a UK plate. */
export class NspPlatesCard extends NspCard<NspPlatesConfig> {
  static override styles = [nspStyles, css`
    ha-card { padding: 4px 0 6px; container-type: inline-size; }
    .hd { height: ${HEAD}px; flex: none; display: flex; align-items: center; gap: 12px; padding: 0 16px; font-weight: 500; }
    .hd .n { flex: 1; }
    .hd .c { font-size: 13px; font-weight: 400; color: var(--quiet); }
    .r { height: ${ROW}px; flex: none; width: 100%; display: flex; align-items: baseline; gap: 12px; padding: 4px 16px 0; box-sizing: border-box; text-align: left; }
    .p { flex: none; min-width: 112px; line-height: 18px; box-sizing: border-box; padding: 3px 8px; border-radius: 4px; border: 1.5px solid var(--track); font-size: 15px; font-weight: 500;
      letter-spacing: .6px; text-align: center; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .k .p { background: #f5c518; border-color: #f5c518; color: #111; }
    .vi { flex: none; width: 24px; height: 24px; align-self: center; --mdc-icon-size: 24px; display: block; }
    .vi ha-icon { display: block; width: 100%; height: 100%; color: inherit; }
    .vm { background: currentColor; -webkit-mask: var(--src) center / contain no-repeat; mask: var(--src) center / contain no-repeat; }
    .nm { flex: 1; min-width: 0; font-size: 15px; line-height: 26px; color: var(--quiet); }
    .k .nm { color: var(--ink); }
    .t { flex: none; font-size: 14px; line-height: 26px; color: var(--quiet); }
    /* Half a dashboard column: a smaller plate leaves room for the name. */
    @container (max-width: 300px) {
      .hd { padding: 0 12px; }
      .r { padding: 4px 12px 0; gap: 8px; }
      .p { min-width: 84px; padding: 2px 5px; font-size: 13px; letter-spacing: .3px; }
      .nm { font-size: 14px; }
      .vi { width: 20px; height: 20px; --mdc-icon-size: 20px; }
      .t { font-size: 13px; }
    }
    .new { animation: hit 1.4s ease-out; }
    .new.k { animation-name: hitk; }
    @keyframes hit { from { background: #333335; } to { background: transparent; } }
    @keyframes hitk { from { background: #3a3317; } to { background: transparent; } }
    @media (prefers-reduced-motion: reduce) { .new { animation: none; } }
  `];

  static getConfigElement() { return document.createElement("nsp-plates-card-editor"); }
  static getStubConfig(hass?: HomeAssistant): Partial<NspPlatesConfig> {
    const ids = Object.keys(hass?.states ?? {}).filter((e) => e.startsWith("event."));
    return { entity: ids.find((e) => e.endsWith("_vehicle")) ?? ids[0] ?? "event.driveway_vehicle" };
  }

  private _hits: PlateHit[] = [];
  private _seen: Record<string, HassEntity | undefined> = {};
  private _loadedFor?: string;
  private _new?: string;
  private _tick?: number;

  override setConfig(config: NspPlatesConfig) {
    if (!plateEntities(config ?? ({} as NspPlatesConfig)).length) throw new Error("Choose your plate camera's Vehicle event entity (entity)");
    super.setConfig(config);
  }
  protected watched() { return plateEntities(this._config!); }
  private get _rows() { return Math.max(1, this._config?.count ?? 5); }
  override getCardSize() { return Math.ceil((HEAD + this._rows * ROW + PAD) / 50); }

  override connectedCallback() {
    super.connectedCallback();
    // Only the "12 min" times change on their own, so redraw once a minute for them.
    this._tick = window.setInterval(() => this.requestUpdate(), 60_000);
  }
  override disconnectedCallback() { super.disconnectedCallback(); clearInterval(this._tick); }

  override willUpdate() {
    const hass = this._hass!, ids = this.watched(), key = `${ids.join(",")}|${this._config!.hours ?? 168}`;
    if (this._loadedFor !== key) {
      this._loadedFor = key;
      this._hits = [];
      this._seen = {};
      this._new = undefined;
      void this._load(hass, ids, key);
    }
    for (const id of ids) {
      const s = hass.states[id], before = id in this._seen;
      if (before && this._seen[id] === s) continue;
      this._seen[id] = s;
      const h = plateHit(id, s);
      if (!h) continue;
      const fresh = !this._hits.some((x) => x.id === h.id);
      this._hits = [...this._hits.filter((x) => x.id !== h.id), h];
      // Light up a car that arrives while the card is showing, not the one already there when it opened.
      if (before && fresh) this._new = h.id;
    }
  }

  /** The cars before the card opened come from the recorder, so nothing needs storing or a webhook. */
  private async _load(hass: HomeAssistant, ids: string[], key: string) {
    const hours = this._config!.hours ?? 168, now = Date.now();
    try {
      const res = await hass.callWS<Record<string, HistRow[]>>({
        type: "history/history_during_period",
        start_time: new Date(now - hours * 3600e3).toISOString(),
        end_time: new Date(now).toISOString(),
        entity_ids: ids,
        minimal_response: false,
        no_attributes: false,
        significant_changes_only: false,
      });
      if (this._loadedFor !== key) return;
      const past: PlateHit[] = [];
      for (const id of ids) for (const r of res?.[id] ?? []) {
        const h = plateHit(id, { state: r.s, attributes: r.a }, (r.lu ?? r.lc ?? 0) * 1000);
        if (h) past.push(h);
      }
      const live = new Set(this._hits.map((h) => h.id));
      this._hits = [...past.filter((h) => !live.has(h.id)), ...this._hits];
      this.requestUpdate();
    } catch { /* no recorder or no history yet: show what arrives from now on */ }
  }

  private _tap(camera: string) {
    const a = actionFor(this._config!, "tap");
    runAction(this, this._hass!, a, camera);
  }

  /** Home Assistant's icon, or your own SVG file drawn through a mask so it takes the car's colour too. */
  private _icon(icon: string, tint: string) {
    return icon.includes("/") ? html`<span class="vi vm" style=${`color:${tint};--src:url("${icon.replace(/"/g, "")}")`}></span>`
      : html`<span class="vi" style=${`color:${tint}`}><ha-icon .icon=${icon}></ha-icon></span>`;
  }

  override render() {
    const hass = this._hass!, cfg = this._config!, ids = this.watched(), rows = plateRows(this._hits, cfg), now = Date.now();
    const first = hass.states[ids[0]];
    const name = cfg.name ?? (first ? nameOf(first, ids[0]).replace(/\s*vehicle( detected)?$/i, "") : "Number plates");
    const h = HEAD + this._rows * ROW + PAD;
    return html`<ha-card style="min-height:${h}px">
      <div class="hd"><span class="n cut">${name}</span><span class="c">Last ${this._rows}</span></div>
      ${!first ? html`<div class="empty">${ids[0]} wasn't found</div>`
        : !rows.length ? html`<div class="empty">No plates read yet</div>`
        : repeat(rows, (r) => r.id, (r) => html`
          <button class="r ${r.known ? "k" : ""} ${r.id === this._new ? "new" : ""}" aria-label=${`${r.plate}, ${[r.name, r.desc].filter(Boolean).join(", ") || "unknown"}, ${plateAgo(r.t, now)}`} @click=${() => this._tap(r.camera)}>
            <span class="p">${r.plate}</span>${this._icon(r.icon, r.tint)}<span class="nm cut">${r.name ?? r.desc ?? "Unknown"}</span><span class="t">${plateAgo(r.t, now)}</span>
          </button>`)}
    </ha-card>`;
  }
}
