import { css, html, nothing } from "lit";
import { actionFor, runAction } from "../../shared/actions";
import { summaryOf, toneOf, topServices, type NspServicesConfig } from "../services/logic";
import { ServicesBase, routeView, servicesStyles } from "../services/parts";
import { nspStyles } from "./base";

/** Services on the wall panel: how many are up, the routes in, and the few that matter, anything down first. */
export class NspServicesCard extends ServicesBase<NspServicesConfig> {
  static override styles = [nspStyles, servicesStyles, css`
    ha-card { padding: 14px 16px 6px; gap: 14px; justify-content: space-between; font-variant-numeric: tabular-nums; }
    .hd { display: flex; align-items: flex-end; justify-content: space-between; gap: 12px; }
    .cap { font-size: 15px; color: var(--soft); }
    .big { font-size: 56px; line-height: 58px; font-weight: 500; letter-spacing: -1px; white-space: nowrap; }
    .big small { font-size: 24px; font-weight: 400; letter-spacing: 0; color: var(--soft); }
    .by { min-width: 0; padding-bottom: 6px; text-align: right; font-size: 15px; line-height: 23px; color: var(--soft); }
    .by b { font-weight: 500; color: var(--ink); }
    .r { width: 100%; height: 42px; display: flex; align-items: center; gap: 10px; border-top: 1px solid var(--line); text-align: left; --ic: 26px; }
    .r .ic { border-radius: 6px; }
    .r .n { flex: 1; min-width: 0; font-weight: 500; }
    .r .s { flex: 0 1 auto; min-width: 0; font-size: 15px; }
    .r .u { flex: none; width: 58px; text-align: right; font-size: 15px; }
  `];

  static getConfigElement() { return document.createElement("nsp-services-card-editor"); }
  static getStubConfig(): Partial<NspServicesConfig> { return { count: 4 }; }

  override getCardSize() { return 8; }

  override render() {
    const cfg = this._config!, all = this.sections(), rows = topServices(all, cfg), sum = summaryOf(all, this.hasKuma);
    const up = all.reduce((n, s) => n + s.up, 0), checked = all.reduce((n, s) => n + s.checked, 0);
    const uptime = rows.some((s) => s.uptime);
    return html`<ha-card>
      <div class="hd">
        <div><div class="cap">${cfg.name ?? "Services up"}</div>${checked ? html`<div class="big">${up}<small> of ${checked}</small></div>` : html`<div class="quiet" style="margin-top:8px">${sum.text}</div>`}</div>
        ${checked && all.length > 1 ? html`<div class="by">${all.filter((s) => s.checked).slice(0, 3).map((s) => html`<div class="cut">${s.name} <b>${s.up} of ${s.checked}</b></div>`)}</div>` : nothing}
      </div>
      ${cfg.routes === false ? nothing : all.map((s) => routeView(s))}
      ${rows.length ? html`<div>${rows.map((s) => html`
        <button class="r" aria-label=${`${s.name}, ${s.text}`} @click=${() => runAction(this, this._hass!, actionFor(cfg, "tap"), s.entity)}>
          <span class="dot ${toneOf(s)}"></span>${this.icon(s)}<span class="n cut">${s.name}</span><span class="s cut ${s.response ? "quiet" : toneOf(s)}">${s.response || s.text}</span>${uptime ? html`<span class="u">${s.uptime}</span>` : nothing}
        </button>`)}</div>` : nothing}
    </ha-card>`;
  }
}
