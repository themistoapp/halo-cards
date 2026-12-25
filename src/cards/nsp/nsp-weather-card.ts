import { css, html, nothing } from "lit";
import { unitParts } from "../../shared/tile";
import type { HomeAssistant } from "../../shared/types";
import { NspCard, nspStyles, titleBar, titleStyles, wifi, wifiStyles } from "./base";
import { stationState, weatherEntities, weatherRows, withStation, type NspWeatherConfig, type WeatherPart } from "./weather-logic";

const LOOK: Record<WeatherPart, [icon: string, colour: string]> = {
  temperature: ["mdi:thermometer", "#ff8a3d"], humidity: ["mdi:water-percent", "#5ac8fa"], pressure: ["mdi:gauge", "#b9b9bb"],
  wind: ["mdi:weather-windy", "#5fe0d4"], gust: ["mdi:windsock", "#5fe0d4"], rain: ["mdi:weather-rainy", "#5ac8fa"],
};

/** The weather station: an icon and a figure for each reading, with the station's own uptime and Wi-Fi in the title bar. */
export class NspWeatherCard extends NspCard<NspWeatherConfig> {
  static override styles = [nspStyles, titleStyles, wifiStyles, css`
    ha-card { font-variant-numeric: tabular-nums; }
    .ttl span { display: inline-flex; align-items: center; gap: 6px; align-self: center; }
    .ttl .up + .wf { margin-left: 8px; }
    .g { flex: 1; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); grid-auto-rows: minmax(60px, 1fr); column-gap: 24px; padding: 2px var(--pad); }
    .r { display: flex; align-items: center; gap: 12px; min-width: 0; text-align: left; border-top: 1px solid var(--line); }
    .r:nth-child(-n+2) { border-top: 0; }
    .r > ha-icon { flex: none; --mdc-icon-size: 26px; display: flex; }
    .t { min-width: 0; display: flex; flex-direction: column; gap: 3px; }
    .v { font-size: 21px; font-weight: 300; line-height: 1.1; white-space: nowrap; }
    .v .unit { font-size: 13px; font-weight: 400; color: var(--quiet); margin-left: 3px; }
    .d { font-size: 13px; color: var(--quiet); }
    .d ha-icon { --mdc-icon-size: 13px; display: inline-flex; margin-left: 4px; vertical-align: -1px; transition: transform .6s ease-out; }
    .msg { padding: 16px var(--pad); font-size: 15px; color: var(--soft); }
    @container card (max-width: 349px) { .ttl .up:has(+ .wf) { display: none; } }
    @container card (max-width: 399px) { .ttl .wf i { display: none; } }
    @container card (max-width: 299px) { .g { column-gap: 12px; } .r { gap: 8px; } .r > ha-icon { --mdc-icon-size: 20px; } .v { font-size: 17px; } .d ha-icon { display: none; } .ttl .up { display: none; } }
    /* The smallest: one to a line. */
    @container card (max-width: 209px) { .g { grid-template-columns: minmax(0, 1fr); grid-auto-rows: 44px; } .r:nth-child(2) { border-top: 1px solid var(--line); } .t { flex: 1; flex-direction: row; align-items: baseline; justify-content: space-between; gap: 8px; } }
    @container card (min-width: 640px) {
      .g { grid-template-columns: repeat(3, minmax(0, 1fr)); }
      .r:nth-child(3) { border-top: 0; }
    }
    @media (prefers-reduced-motion: reduce) { .d ha-icon { transition: none; } }
  `];

  static getConfigElement() { return document.createElement("nsp-weather-card-editor"); }
  static getStubConfig(hass: HomeAssistant) {
    const find = (re: RegExp) => Object.keys(hass.states).find((e) => e.startsWith("sensor.") && re.test(e));
    return { temperature: find(/outdoor.*temp|temp.*outdoor|weather_station_temp/), wind_speed: find(/wind_speed/), rain_today: find(/rain.*(today|daily)/) };
  }

  private _tick?: number;
  override connectedCallback() {
    super.connectedCallback();
    // The time since the last reading grows without one.
    this._tick = window.setInterval(() => this.requestUpdate(), 60_000);
  }
  override disconnectedCallback() { super.disconnectedCallback(); clearInterval(this._tick); }

  protected watched(hass: HomeAssistant) { return weatherEntities(withStation(hass, this._config!)); }
  override getGridOptions() { return { columns: 12, rows: "auto", min_columns: 6, min_rows: 3 }; }
  override getCardSize() { return 4; }

  private _more(entityId: string) { this.dispatchEvent(new CustomEvent("hass-more-info", { detail: { entityId }, bubbles: true, composed: true })); }

  override render() {
    const hass = this._hass!, cfg = withStation(hass, this._config!), rows = weatherRows(hass, cfg), s = stationState(hass, cfg, Date.now());
    const side = s.bad ? s.text : s.text || s.dbm !== undefined ? html`${s.text ? html`<span class="up">${s.text}</span>` : nothing}${s.dbm !== undefined ? wifi(s.dbm) : nothing}` : "";
    return html`<ha-card>${titleBar(cfg.name ?? "Weather station", side, s.bad ? "bad" : "")}
      ${rows.length ? html`<div class="g">${rows.map((r) => {
        const [icon, colour] = LOOK[r.part], u = unitParts(r.unit);
        return html`<button class="r" aria-label=${`${r.label}: ${r.value} ${r.unit}${r.detail && r.detail !== r.label ? `, ${r.detail}` : ""}`} @click=${() => this._more(r.entity)}>
          <ha-icon .icon=${icon} style=${`color:${colour}`}></ha-icon>
          <span class="t"><span class="v">${u.pre}${r.value}${u.inline}${u.small ? html`<span class="unit">${u.small}</span>` : nothing}</span>
            ${r.detail ? html`<span class="d cut">${r.detail}${r.rotate !== undefined ? html`<ha-icon .icon=${"mdi:navigation"} style=${`transform:rotate(${r.rotate}deg)`}></ha-icon>` : nothing}</span>` : nothing}</span>
        </button>`; })}</div>` : html`<div class="msg">Choose your station’s sensors in the card’s settings.</div>`}
    </ha-card>`;
  }
}
