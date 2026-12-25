import { css, html, nothing } from "lit";
import { state } from "lit/decorators.js";
import type { HomeAssistant } from "../../shared/types";
import { buildMedia, watchedMedia, type MediaModel } from "../media/logic";
import { NspCard, firstOf, nameOf, nspStyles } from "./base";
import { mediaLine, type NspMediaConfig } from "./logic";

const PLAY = "M6 4v16l14-8z", PAUSE = "M6.5 5h3.800v14H6.500zM13.700 5h3.800v14h-3.800z";

export class NspMediaCard extends NspCard<NspMediaConfig> {
  static override styles = [nspStyles, css`
    ha-card { min-height: 216px; }
    .top { flex: none; display: flex; align-items: center; gap: 18px; height: 88px; box-sizing: border-box; padding: 14px var(--pad) 8px; }
    .art { flex: none; width: 64px; height: 64px; border-radius: 6px; object-fit: cover; background: #2b2b2d; color: var(--quiet); display: grid; place-items: center; }
    .txt { flex: 1; min-width: 0; }
    .title { font-size: 21px; font-weight: 500; }
    .sub { margin-top: 4px; font-size: 15px; color: var(--quiet); }
    .sub b { color: var(--soft); font-weight: 500; }
    .vol { flex: none; display: flex; align-items: center; gap: 12px; height: 52px; padding: 0 var(--pad); color: #a3a3a5; }
    .vol svg { flex: none; }
    .slide { position: relative; flex: 1; min-width: 0; height: 52px; }
    .slide i { position: absolute; left: 0; top: 23px; width: 100%; height: 6px; border-radius: 3px; background: var(--track); }
    .slide i + i { background: var(--ink); }
    input { -webkit-appearance: none; appearance: none; position: absolute; left: 0; top: 0; width: 100%; height: 52px; margin: 0; background: none; cursor: pointer; touch-action: pan-y; }
    input::-webkit-slider-thumb { -webkit-appearance: none; width: 24px; height: 24px; border-radius: 50%; background: var(--ink); }
    input::-moz-range-thumb { width: 24px; height: 24px; border: 0; border-radius: 50%; background: var(--ink); }
    input:disabled { cursor: default; opacity: .35; }
    .keys { flex: 1; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); min-height: 70px; padding-bottom: 4px; border-top: 1px solid var(--line); color: #d4d4d6; }
    .keys button { display: grid; place-items: center; }
    .bar { position: absolute; left: 0; right: 0; bottom: 0; height: 4px; background: #39393b; }
    .bar i { display: block; height: 4px; background: var(--ink); transform-origin: 0 0; }
    @container card (max-width: 299px) {
      .top { gap: 12px; }
      .art { width: 52px; height: 52px; }
      .title { font-size: 17px; }
      .sub { font-size: 13px; }
      .vol > svg { display: none; }
    }
    /* Wide: the track, volume and controls on one row. */
    @container card (min-width: 640px) {
      ha-card { flex-direction: row; align-items: center; min-height: 104px; }
      .top { flex: 1 1 0; min-width: 0; }
      .vol { flex: 0 1 190px; }
      .keys { flex: none; grid-template-columns: repeat(3, 56px); height: 100%; padding: 0 12px 0 0; border: 0; }
    }
  `];

  static getConfigElement() { return document.createElement("nsp-media-card-editor"); }
  static getStubConfig(hass?: HomeAssistant): Partial<NspMediaConfig> { return { entity: firstOf(hass, "media_player") ?? "media_player.living_room" }; }

  /** Volume under the finger, shown until the player reports back. */
  @state() private _draft?: number;
  private _timer?: number;
  private _clear?: number;
  private _sentAt = 0;

  override setConfig(config: NspMediaConfig) {
    if (!config?.entity) throw new Error("Choose a media player (entity)");
    super.setConfig(config);
  }
  protected watched(hass: HomeAssistant) { return watchedMedia(this._config!, hass); }
  override getCardSize() { return 4; }
  override getGridOptions() { return { columns: 12, rows: "auto", min_columns: 6, min_rows: 4 }; }
  override connectedCallback() { super.connectedCallback(); this.requestUpdate(); }
  override disconnectedCallback() { super.disconnectedCallback(); clearInterval(this._timer); clearTimeout(this._clear); this._timer = undefined; this._draft = undefined; }

  private _model() { return buildMedia(this._hass!, this._config!); }
  private _svc(service: string, data: Record<string, unknown> = {}) { this._hass!.callService("media_player", service, { entity_id: this._config!.entity, ...data }); }

  protected override updated() {
    const m = this._model(), tick = m?.phase === "playing" && m.dur > 0;
    this._progress(m);
    if (tick && !this._timer) this._timer = window.setInterval(() => this._progress(this._model()), 1000);
    if (!tick) { clearInterval(this._timer); this._timer = undefined; }
  }
  /** Moves the bar on its own, without redrawing the card every second. */
  private _progress(m?: MediaModel) {
    const el = this.renderRoot.querySelector<HTMLElement>(".bar i");
    if (el && m?.dur) el.style.transform = `scaleX(${Math.min(1, Math.max(0, m.pos / m.dur)).toFixed(4)})`;
  }

  /** Follows the drag, sending at most every 300 ms, and always the final value. */
  private _volume(e: Event, final: boolean) {
    const v = Number((e.target as HTMLInputElement).value);
    this._draft = v;
    if (final || Date.now() - this._sentAt > 300) { this._sentAt = Date.now(); this._svc("volume_set", { volume_level: v / 100 }); }
    clearTimeout(this._clear);
    this._clear = window.setTimeout(() => { this._draft = undefined; }, 2000);
  }

  override render() {
    const cfg = this._config!, m = this._model();
    if (!m) return html`<ha-card><div class="empty">${cfg.name || nameOf(this._hass!.states[cfg.entity], cfg.entity)} is unavailable</div></ha-card>`;
    const t = mediaLine(m, cfg.name || nameOf(m.main, cfg.entity));
    const vol = this._draft ?? Math.round((m.volume ?? 0) * 100), playing = m.phase === "playing";
    return html`<ha-card>
      <div class="top">
        ${m.art ? html`<img class="art" src=${m.art} alt="" width="64" height="64">`
          : html`<div class="art"><svg width="34" height="34" viewBox="0 0 24 24" fill="currentColor"><path d="M12 3v10.600A4 4 0 1 0 14 17V7h4V3z"/></svg></div>`}
        <div class="txt"><div class="title cut">${t.title}</div><div class="sub cut">${t.who ? html`<b>${t.who}</b> • ` : nothing}${t.where}</div></div>
      </div>
      <div class="vol">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M7 9.500v5h3.500L15 18.500v-13L10.500 9.500z"/></svg>
        <div class="slide"><i></i><i style="width:${vol}%"></i>
          <input type="range" min="0" max="100" aria-label="Volume" .value=${String(vol)} ?disabled=${!m.can.volume}
            @input=${(e: Event) => this._volume(e, false)} @change=${(e: Event) => this._volume(e, true)}></div>
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round"><path d="M2 9.500v5h3.500L10 18.500v-13L5.500 9.500z" fill="currentColor" stroke="none"/><path d="M13 9.500a3.500 3.500 0 0 1 0 5M16 7a7 7 0 0 1 0 10M19 4.500a10.500 10.500 0 0 1 0 15"/></svg>
      </div>
      <div class="keys">
        <button aria-label="Previous" ?disabled=${!m.can.prev} @click=${() => this._svc("media_previous_track")}><svg width="32" height="32" viewBox="0 0 24 24" fill="currentColor"><path d="M4.500 5h2.500v14H4.500zM20 5v14L8 12z"/></svg></button>
        <button aria-label=${playing ? "Pause" : "Play"} ?disabled=${!m.can.play} @click=${() => this._svc("media_play_pause")}><svg width="34" height="34" viewBox="0 0 24 24" fill="currentColor"><path d=${playing ? PAUSE : PLAY}/></svg></button>
        <button aria-label="Next" ?disabled=${!m.can.next} @click=${() => this._svc("media_next_track")}><svg width="32" height="32" viewBox="0 0 24 24" fill="currentColor"><path d="M17 5h2.500v14H17zM4 5v14l12-7z"/></svg></button>
      </div>
      ${m.title && m.dur ? html`<div class="bar"><i></i></div>` : nothing}
    </ha-card>`;
  }
}
