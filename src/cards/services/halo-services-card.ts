import { css, html, nothing } from "lit";
import { fireMoreInfo } from "../../shared/util";
import { nspStyles } from "../nsp/base";
import { summaryOf, type Section, type Service, type ServicesConfig } from "./logic";
import { ServicesBase, routeView, servicesStyles, statusLine } from "./parts";

const OUT = html`<svg class="out" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17L17 7M9 7h8v8"/></svg>`;

/** Every service in sections, each under the route its services share, with status, uptime, addresses and ports. */
export class HaloServicesCard extends ServicesBase<ServicesConfig> {
  static override styles = [nspStyles, servicesStyles, css`
    :host { height: auto; }
    ha-card { height: auto; font-size: 16px; padding: 16px; background: #000; container-type: inline-size; }
    h2, h3, p { margin: 0; font-weight: 500; }
    .top { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 14px; }
    .top h2 { font-size: 28px; }
    .top p { margin-top: 6px; font-weight: 400; }
    .tabs { display: flex; flex-wrap: wrap; gap: 6px; }
    .tabs button { height: 44px; padding: 0 16px; border-radius: 6px; font-size: 15px; font-weight: 500; background: var(--card); color: #d6d6d8; }
    .tabs button[aria-pressed="true"] { background: var(--ink); color: #111112; }
    section { margin-top: 28px; }
    .hd { display: flex; align-items: baseline; gap: 10px; margin-bottom: 14px; }
    .hd h3 { font-size: 20px; }
    .hd span { font-size: 15px; color: var(--soft); }
    .grp { margin: 18px 0 10px; font-size: 15px; color: var(--soft); }
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 300px), 1fr)); gap: 12px; margin-top: 14px; }
    .grp + .grid { margin-top: 0; }
    .svc { min-width: 0; padding: 0 16px 4px; border-radius: 8px; background: var(--card); }
    .head { width: 100%; display: flex; align-items: center; gap: 12px; padding: 14px 0; text-align: left; }
    .who { flex: 1; min-width: 0; }
    .who .n { display: block; font-size: 18px; font-weight: 500; line-height: 22px; }
    .st { display: flex; align-items: center; gap: 7px; margin-top: 3px; font-size: 15px; line-height: 20px; }
    .st .ms { flex: none; color: var(--soft); }
    .up { flex: none; text-align: right; font-size: 18px; font-weight: 500; line-height: 22px; font-variant-numeric: tabular-nums; }
    .up small { display: block; margin-top: 3px; font-size: 14px; font-weight: 400; line-height: 20px; color: var(--soft); }
    .row { display: flex; align-items: center; gap: 10px; min-height: 44px; border-top: 1px solid var(--line); font-size: 15px; color: var(--ink); text-decoration: none; }
    a.row:active { opacity: .5; }
    a.row:focus-visible { outline: var(--halo-focus, 0px) solid var(--ink); outline-offset: -3px; }
    .row .l { flex: none; width: 62px; font-size: 14px; color: var(--soft); }
    .row .t { flex: 1; min-width: 0; font-variant-numeric: tabular-nums; }
    .row .t i { font-style: normal; color: var(--soft); }
    .out { flex: none; width: 18px; height: 18px; fill: none; stroke: var(--quiet); stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
  `];

  static getConfigElement() { return document.createElement("halo-services-card-editor"); }
  static getStubConfig(): Partial<ServicesConfig> { return { name: "Services" }; }

  private _only?: string;

  override getCardSize() { return 12; }
  override getGridOptions() { return { columns: "full", rows: "auto", min_columns: 9 }; }

  private _show(name?: string) { this._only = name; this.requestUpdate(); }

  private _service(s: Service) {
    return html`<div class="svc">
      <button class="head" ?disabled=${!s.entity} style="opacity:1" aria-label=${`${s.name}, ${s.text}${s.uptime ? `, ${s.uptime} over ${s.period}` : ""}`} @click=${() => s.entity && fireMoreInfo(this, s.entity)}>
        ${this.icon(s)}
        <span class="who"><span class="n cut">${s.name}</span><span class="st">${statusLine(s)}${s.response ? html`<span class="ms">${s.response}</span>` : nothing}</span></span>
        ${s.uptime ? html`<span class="up">${s.uptime}<small>${s.period}</small></span>` : nothing}
      </button>
      ${s.rows.map((r) => {
        const inner = html`<span class="l cut">${r.label}</span><span class="t cut">${r.text}${r.note ? html`<i> ${r.note}</i>` : nothing}</span>`;
        return r.url ? html`<a class="row" href=${r.url} target="_blank" rel="noopener noreferrer">${inner}${OUT}</a>` : html`<div class="row">${inner}</div>`;
      })}
    </div>`;
  }

  private _section(sec: Section) {
    const groups = [...new Set(sec.services.map((s) => s.group))];
    return html`<section>
      <div class="hd"><h3>${sec.name}</h3>${sec.checked ? html`<span>${sec.up} of ${sec.checked} up</span>` : nothing}</div>
      ${routeView(sec)}
      ${groups.map((g) => html`${g ? html`<div class="grp">${g}</div>` : nothing}<div class="grid">${sec.services.filter((s) => s.group === g).map((s) => this._service(s))}</div>`)}
    </section>`;
  }

  override render() {
    const all = this.sections(), sum = summaryOf(all, this.hasKuma);
    const only = all.some((s) => s.name === this._only) ? this._only : undefined;
    const tab = (label: string, name?: string) => html`<button aria-pressed=${only === name ? "true" : "false"} @click=${() => this._show(name)}>${label}</button>`;
    return html`<ha-card>
      <div class="top"><div><h2>${this._config!.name ?? "Services"}</h2><p class=${sum.tone}>${sum.text}</p></div>
        ${all.length > 1 ? html`<div class="tabs" role="group" aria-label="Show">${tab("All")}${all.map((s) => tab(s.name, s.name))}</div>` : nothing}</div>
      ${all.filter((s) => !only || s.name === only).map((s) => this._section(s))}
    </ha-card>`;
  }
}
