import { LitElement, css, html, nothing, svg, unsafeCSS, type TemplateResult } from "lit";
import { setLocale } from "../../shared/format";
import type { HassEntity, HomeAssistant } from "../../shared/types";
import { wifiBars } from "./tailwind-logic";

// Cards for the Sonoff NSPanel Pro (480 x 480, slow processor): always dark, flat colours, no blur, shadows or looping
// animation, and a redraw only when one of the card's own entities changes. How they look and adapt is set out in
// design/nsp-guidelines.html: narrow under 300 px, wide from 640 px, by the card's own width (the "card" container).

export const nspStyles = css`
  :host { display: block; height: 100%; container: card / inline-size; --ink: #f2f2f2; --soft: #b9b9bb; --quiet: #8f8f91; --line: #2b2b2d; --track: #4b4b4d; --card: #1d1d1e; --heat: #ff8a3d; --good: #4cd964; --warn: #ffb84d; --bad: #ff7a70; }
  ha-card { --pad: 20px; display: flex; flex-direction: column; position: relative; box-sizing: border-box; height: 100%; min-height: 104px; overflow: hidden; border: 0; border-radius: 8px; box-shadow: none; background: var(--card); color: var(--ink);
    font-family: Roboto, var(--ha-font-family-body, sans-serif); font-size: 17px; line-height: 1.2; -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; }
  button { font: inherit; color: inherit; border: 0; margin: 0; padding: 0; min-width: 0; background: none; cursor: pointer; touch-action: manipulation; -webkit-tap-highlight-color: transparent; }
  button:active:not(:disabled) { opacity: .5; }
  button:disabled { cursor: default; opacity: .35; }
  button:focus-visible, input:focus-visible { outline: var(--halo-focus, 0px) solid var(--ink); outline-offset: -3px; }
  svg { display: block; }
  .cut { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .empty { margin: auto; padding: 0 20px; color: var(--quiet); text-align: center; }
  @container card (max-width: 299px) { ha-card { --pad: 16px; } }
`;

/** The title bar of the larger cards: name on the left, how things stand on the right, and a hairline under both. */
export const titleStyles = css`
  .ttl { flex: none; display: flex; align-items: baseline; justify-content: space-between; gap: 12px; margin: 0 var(--pad); padding: 14px 0 12px; font-size: 15px; color: var(--soft); border-bottom: 1px solid var(--line); }
  .ttl b { font-size: 21px; font-weight: 500; color: var(--ink); }
  .ttl span { flex: none; white-space: nowrap; }
  .ttl span:has(nsp-status) { align-self: center; }
  .ttl i { font-style: normal; }
  .ttl .bad { color: var(--bad); }
  .ttl .warn { color: var(--warn); }
  @container card (max-width: 299px) { .ttl .wide, .ttl i:not(.up) { display: none; } .ttl { font-size: 13px; } .ttl b { font-size: 17px; } }
`;
/** tone: "bad" or "warn" colour the right side. "wide" leaves it out under 300 px, where the card says it elsewhere. more: a detail that also goes under 300 px. */
export const titleBar = (name: string, side: string | TemplateResult = "", tone = "", more = "") => html`<div class="ttl"><b class="cut">${name}</b>${side ? html`<span class=${tone}>${side}${more ? html`<i> · ${more}</i>` : nothing}</span>` : nothing}</div>`;

export const wifiStyles = css`
  .wf { display: inline-flex; align-items: center; gap: 6px; white-space: nowrap; }
  .wf rect { fill: var(--track); }
  .wf rect.on { fill: var(--good); }
  .wf.weak rect.on { fill: var(--warn); }
  .wf i { font-style: normal; }
`;
export const wifi = (dbm: number) => { const bars = wifiBars(dbm); return html`<span class="wf ${bars === 1 ? "weak" : ""}"><svg width="20" height="14" viewBox="0 0 20 14" role="img" aria-label=${`Wi-Fi ${bars} of 4 bars`}>
  ${[0, 1, 2, 3].map((i) => svg`<rect class=${i < bars ? "on" : ""} x=${i * 5.3} y=${10 - i * 3.2} width="3.8" height=${4 + i * 3.2} rx="1"></rect>`)}</svg><i>${dbm} dBm</i></span>`; };

/** The main figure of a row or tile: 48 px on the panel, easing to 36 px on a narrow card. Nothing else scales. */
export const FIGURE = unsafeCSS("clamp(36px, 10.6cqw, 48px)");

/** How long a tapped preset stays highlighted. Scenes have no "active" state and Sonos rarely says which favourite is on, so it then goes back to grey. */
export const LIT_MS = 10_000;

/** Keeps hass out of Lit's reactive properties, so the many state changes that don't concern the card cost nothing. */
export abstract class NspCard<C extends { type: string }> extends LitElement {
  protected _config?: C;
  protected _hass?: HomeAssistant;

  /** Entities whose changes redraw the card. */
  protected abstract watched(hass: HomeAssistant): string[];

  setConfig(config: C) {
    if (!config || typeof config !== "object") throw new Error("Invalid configuration");
    this._config = config;
    this.requestUpdate();
  }
  set hass(hass: HomeAssistant) {
    const old = this._hass;
    this._hass = hass;
    setLocale(hass);
    if (!this._config) return;
    if (!old || this.watched(hass).some((id) => old.states[id] !== hass.states[id])) this.requestUpdate();
  }
  getCardSize() { return 2; }
  /** "auto": as tall as the design (104 px), so the cards stack to fill the panel. A set number of rows stretches them. */
  getGridOptions(): Record<string, unknown> { return { columns: 12, rows: "auto", min_columns: 6, min_rows: 2 }; }
  override shouldUpdate() { return !!this._config && !!this._hass; }
}

export const firstOf = (hass: HomeAssistant | undefined, domain: string): string | undefined => Object.keys(hass?.states ?? {}).find((e) => e.startsWith(`${domain}.`));
export const nameOf = (s: HassEntity | undefined, id: string) => (s?.attributes.friendly_name as string | undefined) ?? id.split(".")[1]?.replace(/_/g, " ") ?? id;
