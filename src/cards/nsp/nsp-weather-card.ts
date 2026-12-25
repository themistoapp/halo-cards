import { css, html, nothing, svg } from "lit";
import { unitParts } from "../../shared/tile";
import type { HomeAssistant } from "../../shared/types";
import { NspCard, nspStyles, titleBar, titleStyles } from "./base";
import { weatherEntities, weatherRows, type NspWeatherConfig, type WeatherPart, type WeatherRow } from "./weather-logic";

const COLOUR: Record<WeatherPart, string> = { direction: "#5fe0d4", wind: "#5fe0d4", rain: "#5ac8fa", air: "#ff8a3d" };
const ICON: Record<WeatherPart, string> = { direction: "mdi:navigation", wind: "mdi:weather-windy", rain: "mdi:weather-rainy", air: "mdi:thermometer" };

// The station on a 120 x 200 grid, scaled to the card's height. Where each part's dot sits, in that grid.
const SCALE = 0.88, OX = 18, OY = 8, ROW_X = 172, BOX_H = 188, ROW_H = 46, ROW_TOP = [2, 48, 94, 140];
const DOT: Record<WeatherPart, [number, number]> = { direction: [26, 28], wind: [94, 23.5], rain: [90, 82], air: [60, 149] };
const BG = "#1d1d1e", LINE = "#76767a";

const station = (k: number) => {
  const b = 1.6 / k, d = 1 / k;
  return svg`<g fill="none" stroke=${LINE} stroke-linecap="round" stroke-linejoin="round">
    <path d="M60 44V200" stroke-width=${b * 1.6}/>
    <path d="M16 42h88" stroke-width=${b * 1.4}/>
    <path d="M26 42v-12M94 42v-12" stroke-width=${b}/>
    <path d="M14 28h26" stroke-width=${b}/><path d="M36 25.5l5 2.5-5 2.5" stroke-width=${d}/>
    <path fill=${BG} d="M6 18l16 10.5L6 31z" stroke-width=${b}/>
    <path d="M80 28h28" stroke-width=${d}/>
    <path fill=${BG} d="M75 28a5 5 0 0 0 10 0z" stroke-width=${b}/><path fill=${BG} d="M103 28a5 5 0 0 0 10 0z" stroke-width=${b}/>
    <circle fill=${BG} cx="94" cy="23.5" r="4.5" stroke-width=${b}/>
    <path d="M60 98h30" stroke-width=${b}/>
    <path fill=${BG} d="M83 91h14v6h-14z" stroke-width=${b}/><path fill=${BG} d="M76 82h28l-7 9h-14z" stroke-width=${b}/>
    <rect fill=${BG} x="49" y="134" width="22" height="30" rx="2.5" stroke-width=${b}/>
    <path d="M53 141h14M53 146h14M53 151h14" stroke-width=${d}/>
    <path d="M56 164v10M64 164v10" stroke-width=${d}/>
  </g>`;
};

/**
 * The weather station: a line drawing of the mast with a coloured dot on each part (vane, cups, rain
 * bucket, sensor box), and a faint line from each to its reading. One sensor per reading, so any integration works.
 */
export class NspWeatherCard extends NspCard<NspWeatherConfig> {
  static override styles = [nspStyles, titleStyles, css`
    ha-card { min-height: 240px; }
    .box { position: relative; flex: none; height: ${BOX_H}px; margin: auto 0; }
    svg.art { position: absolute; left: 0; top: 0; width: ${ROW_X}px; height: ${BOX_H}px; overflow: visible; pointer-events: none; }
    .r { position: absolute; left: ${ROW_X}px; right: var(--pad); height: ${ROW_H}px; display: flex; align-items: center; gap: 12px; text-align: left; }
    .disc { flex: none; width: 32px; height: 32px; border-radius: 16px; display: flex; align-items: center; justify-content: center; }
    .disc ha-icon { --mdc-icon-size: 18px; display: flex; }
    .rot { display: flex; transition: transform .6s ease-out; }
    .t { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
    .v { font-size: 21px; font-weight: 300; line-height: 1.1; white-space: nowrap; }
    .v .unit { font-size: 13px; color: var(--quiet); margin-left: 3px; }
    .d { font-size: 13px; color: var(--quiet); }
    .few { display: none; }
    /* The pressure sits in the title bar when there is room for it. */
    @container card (min-width: 300px) { .few { display: block; } .all { display: none; } }
    /* Narrow: the readings alone. Wide: the details move to the right edge. */
    @container card (min-width: 300px) and (max-width: 349px) { svg.art { left: -14px; } .r { left: 158px; gap: 8px; } }
    @container card (max-width: 299px) { svg.art { display: none; } .r { left: var(--pad); } }
    @container card (min-width: 640px) { .t { flex-direction: row; align-items: baseline; justify-content: space-between; } .d { font-size: 15px; } }
    @media (prefers-reduced-motion: reduce) { .rot { transition: none; } }
  `];

  static getConfigElement() { return document.createElement("nsp-weather-card-editor"); }
  static getStubConfig(hass: HomeAssistant) {
    const find = (re: RegExp) => Object.keys(hass.states).find((e) => e.startsWith("sensor.") && re.test(e));
    return { temperature: find(/outdoor.*temp|temp.*outdoor/), wind_speed: find(/wind_speed/), rain_today: find(/rain.*(today|daily)/) };
  }

  protected watched() { return weatherEntities(this._config!); }
  override getGridOptions() { return { columns: 12, rows: "auto", min_columns: 6, min_rows: 4 }; }
  override getCardSize() { return 4; }

  private _more(entity?: string) {
    if (!entity) return;
    this.dispatchEvent(new CustomEvent("hass-more-info", { detail: { entityId: entity }, bubbles: true, composed: true }));
  }

  private _value(r: WeatherRow) {
    const u = unitParts(r.unit);
    return html`<span class="v">${u.pre}${r.value}${u.inline}${u.small ? html`<span class="unit">${u.small}</span>` : nothing}</span>`;
  }

  override render() {
    const rows = weatherRows(this._hass!, this._config!);
    const k = SCALE, right = OX + 120 * k + 8;
    const lines = rows.map((r, i) => {
      const [x, y] = DOT[r.part], X = OX + x * k, Y = OY + y * k, tx = ROW_X - 8, ty = ROW_TOP[i] + ROW_H / 2, m = Math.max(right, X + 12), mx = (m + tx) / 2;
      return svg`<path d=${`M${X.toFixed(1)} ${Y.toFixed(1)} H${m.toFixed(1)} C${mx.toFixed(1)} ${Y.toFixed(1)} ${mx.toFixed(1)} ${ty} ${tx} ${ty}`} fill="none" stroke="#3a3a3d" stroke-width="1"/>`;
    });
    const dots = rows.map((r) => {
      const [x, y] = DOT[r.part];
      return svg`<circle cx=${x} cy=${y} r=${4.2 / k} fill=${COLOUR[r.part]} stroke=${BG} stroke-width=${1.5 / k}/>`;
    });
    return html`<ha-card>${titleBar(this._config!.name ?? "Weather station", rows.find((r) => r.pressure)?.pressure, "wide")}<div class="box">
      <svg class="art" viewBox=${`0 0 ${ROW_X} ${BOX_H}`} aria-hidden="true">${lines}<g transform=${`translate(${OX} ${OY}) scale(${k})`}>${station(k)}${dots}</g></svg>
      ${rows.map((r, i) => html`<button class="r" style=${`top:${ROW_TOP[i]}px`} ?disabled=${!r.entity} @click=${() => this._more(r.entity)}
          aria-label=${`${r.part}: ${r.value} ${r.unit} ${r.detail}`}>
        <span class="disc" style=${`background:${COLOUR[r.part]}26;color:${COLOUR[r.part]}`}><span class="rot" style=${r.rotate === undefined ? "" : `transform:rotate(${r.rotate}deg)`}><ha-icon .icon=${ICON[r.part]}></ha-icon></span></span>
        <span class="t">${this._value(r)}${r.pressure ? html`${r.humidity ? html`<span class="d cut few">${r.humidity}</span>` : nothing}<span class="d cut all">${r.detail}</span>` : r.detail ? html`<span class="d cut">${r.detail}</span>` : nothing}</span>
      </button>`)}
    </div></ha-card>`;
  }
}
