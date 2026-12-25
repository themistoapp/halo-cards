import { css, html } from "lit";
import { state } from "lit/decorators.js";
import type { HomeAssistant } from "../../shared/types";
import { loadThumbs, type Favourite } from "../media/logic";
import { LIT_MS, NspCard, firstOf, nspStyles } from "./base";
import { presetsOf, type NspMediaPresetsConfig } from "./logic";

const hue = (s: string) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 7);

export class NspMediaPresetsCard extends NspCard<NspMediaPresetsConfig> {
  static override styles = [nspStyles, css`
    /* About four and a half show, so the cut-off one says there is more to scroll to. */
    .row { flex: 1; display: flex; overflow-x: auto; overscroll-behavior-x: contain; scrollbar-width: none; padding: 0 12px; }
    .row::-webkit-scrollbar { display: none; }
    button { flex: 1 0 98px; display: flex; flex-direction: column; justify-content: center; align-items: center; gap: 8px; color: var(--quiet); }
    .pic { flex: none; width: 60px; height: 60px; border-radius: 6px; object-fit: cover; display: grid; place-items: center; color: #fff; font-size: 28px; font-weight: 500; }
    .on { color: var(--ink); }
    .on .pic { outline: 2px solid var(--ink); outline-offset: 2px; }
    .nm { width: 90px; text-align: center; font-size: 13px; font-weight: 500; }
  `];

  static getConfigElement() { return document.createElement("nsp-media-presets-card-editor"); }
  static getStubConfig(hass?: HomeAssistant): Partial<NspMediaPresetsConfig> { return { entity: firstOf(hass, "media_player") ?? "media_player.living_room" }; }

  @state() private _thumbs: Record<string, string> = {};
  @state() private _tapped?: string;
  private _timer?: number;
  private _thumbKey = "";

  override setConfig(config: NspMediaPresetsConfig) {
    if (!config?.entity) throw new Error("Choose a media player (entity)");
    super.setConfig(config);
  }
  private get _sensor() { return this._config!.favourites_entity || "sensor.sonos_favorites"; }
  protected watched() { return [this._sensor]; }

  override disconnectedCallback() { super.disconnectedCallback(); clearTimeout(this._timer); this._tapped = undefined; }

  protected override willUpdate() {
    const hass = this._hass!, cfg = this._config!, key = `${cfg.entity}|${hass.states[this._sensor]?.last_updated ?? ""}`;
    if (hass.states[this._sensor] && key !== this._thumbKey) {
      this._thumbKey = key;
      loadThumbs(hass, cfg.entity).then((t) => { if (this._thumbKey === key) this._thumbs = t; }, () => { /* no pictures: letters instead */ });
    }
  }

  private _play(p: Favourite) {
    this._tapped = p.media_content_id;
    clearTimeout(this._timer);
    this._timer = window.setTimeout(() => { this._tapped = undefined; }, LIT_MS);
    this._hass!.callService("media_player", "play_media", { entity_id: this._config!.entity, media_content_id: p.media_content_id, media_content_type: p.media_content_type });
  }

  override render() {
    const hass = this._hass!, cfg = this._config!, list = presetsOf(hass, cfg);
    if (!list.length) return html`<ha-card><div class="empty">No Sonos favourites found</div></ha-card>`;
    const on = this._tapped;
    return html`<ha-card><div class="row">${list.map((p) => {
      const pic = p.image ?? this._thumbs[p.media_content_id];
      return html`<button class=${on === p.media_content_id ? "on" : ""} aria-label=${`Play ${p.name}`} aria-pressed=${on === p.media_content_id ? "true" : "false"} @click=${() => this._play(p)}>
        ${pic ? html`<img class="pic" src=${pic} alt="" loading="lazy" width="60" height="60">` : html`<span class="pic" style="background:hsl(${hue(p.name)} 42% 38%)">${[...p.name][0] ?? ""}</span>`}
        <span class="nm cut">${p.name}</span></button>`;
    })}</div></ha-card>`;
  }
}
