import { css, html, nothing, svg } from "lit";
import type { HomeAssistant } from "../../shared/types";
import { NspCard } from "../nsp/base";
import { checkServices, kumaIndex, sectionsOf, toneOf, watchedOf, type Health, type KumaIndex, type Section, type Service, type ServicesConfig, type Step } from "./logic";

export const servicesStyles = css`
  :host { --good: #4cd964; --warn: #ffb84d; --bad: #ff7a70; }
  .good { color: var(--good); } .warn { color: var(--warn); } .bad { color: var(--bad); } .quiet { color: var(--soft); }
  .route { display: flex; align-items: flex-start; gap: 8px; }
  .step { flex: 0 1 auto; min-width: 0; display: flex; flex-direction: column; align-items: center; gap: 6px; font-size: 15px; line-height: 20px; white-space: nowrap; }
  .step > .n { max-width: 100%; font-weight: 500; }
  .step > .e { line-height: 22px; }
  .wire { flex: 1 1 0; min-width: 8px; max-width: 110px; margin-top: 9px; border-top: 2px solid var(--quiet); }
  .wire.good { border-color: var(--good); }
  .wire.cut { border-top-style: dashed; }
  .any { flex: none; display: flex; flex-direction: column; gap: 8px; padding-right: 10px; border-right: 2px solid var(--quiet); font-size: 15px; line-height: 22px; white-space: nowrap; }
  .any.good { border-color: var(--good); }
  .any div { display: flex; align-items: center; gap: 6px; color: var(--ink); }
  .any .w { min-width: 56px; font-size: 14px; color: var(--soft); }
  .any .n { flex: 1; font-weight: 500; }
  .mark { flex: none; display: block; width: 22px; height: 22px; fill: none; stroke: currentColor; stroke-width: 2.4; stroke-linecap: round; stroke-linejoin: round; }
  .ic { flex: none; position: relative; display: flex; align-items: center; justify-content: center; box-sizing: border-box; overflow: hidden; width: var(--ic, 38px); height: var(--ic, 38px); border-radius: 8px;
    background: #3a3a3d; font-size: calc(var(--ic, 38px) * .47); font-weight: 500; --mdc-icon-size: calc(var(--ic, 38px) * .63); }
  .ic.art { background: none; }
  .ic.pad { padding: 4px; }
  .ic img { width: 100%; height: 100%; object-fit: contain; }
  .dot { flex: none; width: 9px; height: 9px; border-radius: 50%; background: currentColor; }
`;

const WORDS: Record<Health, string> = { up: "up", down: "down", pending: "being checked again", maintenance: "in maintenance", unknown: "no status", none: "not checked" };
const TONES: Record<Health, string> = { up: "good", down: "bad", pending: "warn", maintenance: "warn", unknown: "quiet", none: "quiet" };
const MARKS: Record<Health, unknown> = {
  up: svg`<path d="M5 12.5l4.5 4.5L19 7.5"/>`, down: svg`<path d="M7 7l10 10M17 7L7 17"/>`, pending: svg`<path d="M12 6v7M12 17.5v.1"/>`,
  maintenance: svg`<path d="M12 6v7M12 17.5v.1"/>`, unknown: svg`<path d="M7 12h10"/>`, none: svg`<path d="M7 12h10"/>`,
};
export const mark = (h: Health) => html`<svg class="mark ${TONES[h]}" viewBox="0 0 24 24" role="img" aria-label=${WORDS[h]}>${MARKS[h]}</svg>`;

/** The way in that a section's services share: each step ticked, ending at the services themselves. */
export function routeView(sec: Section) {
  if (!sec.route.length) return nothing;
  const n = sec.services.length, down = sec.services.filter((s) => s.health === "down").length;
  const [note, tone] = sec.brokenBy !== undefined ? ["Cut off", "bad"] : down ? [`${down} down`, "bad"] : sec.up < sec.checked ? [`${sec.up} of ${sec.checked} up`, "warn"] : sec.checked ? ["None down", "good"] : ["Not checked", "quiet"];
  let cut = false;
  const wire = (from: Step, to?: Step) => {
    cut ||= from.health === "down" || to?.health === "down";
    return html`<div class="wire ${cut ? "cut" : from.health === "up" ? "good" : ""}"></div>`;
  };
  return html`<div class="route" role="group" aria-label=${`Route to ${sec.name}`}>
    ${sec.route.map((s, i) => html`${i ? wire(sec.route[i - 1], s) : nothing}${s.any
      ? html`<div class="any ${s.health === "up" ? "good" : ""}">${s.any.map((a) => html`<div>${a.when ? html`<span class="w">${a.when}</span>` : nothing}<span class="n">${a.name}</span>${mark(a.health)}</div>`)}</div>`
      : html`<div class="step"><span class="n cut ${s.health === "down" ? "bad" : ""}">${s.name}</span>${mark(s.health)}</div>`}`)}
    ${wire(sec.route[sec.route.length - 1])}
    <div class="step"><span class="n">${n} ${n === 1 ? "service" : "services"}</span><span class="e ${tone}">${note}</span></div>
  </div>`;
}

/** A picture, one of Home Assistant's icons, or the first letter. A picture that doesn't load gives way to the letter. */
export function iconView(s: Service, failed: Set<string>, onFail: (src: string) => void) {
  const pic = s.icon?.includes("/") && !failed.has(s.icon), ha = s.icon && !s.icon.includes("/");
  return html`<span class="ic ${pic ? "art" : ""} ${pic && s.iconBackground ? "pad" : ""}" aria-hidden="true" style=${s.iconBackground && (pic || ha) ? `background:${s.iconBackground.replace(/[;"{}]/g, "")}` : ""}>${
    pic ? html`<img src=${s.icon!} alt="" loading="lazy" @error=${() => onFail(s.icon!)}>` : ha ? html`<ha-icon .icon=${s.icon}></ha-icon>` : s.name.slice(0, 1).toUpperCase()}</span>`;
}

export const statusLine = (s: Service) => html`<span class="dot ${toneOf(s)}"></span><span class="cut ${toneOf(s)}">${s.text}</span>`;

/** What both cards share: finding the monitors, and redrawing only for them. */
export abstract class ServicesBase<C extends ServicesConfig> extends NspCard<C> {
  private _ix?: KumaIndex;
  private _regs: unknown[] = [];
  private _ids: string[] = [];
  private _tick?: number;
  protected _failed = new Set<string>();

  override setConfig(config: C) {
    checkServices(config);
    super.setConfig(config);
    this._regs = [];
  }
  protected index(hass: HomeAssistant): KumaIndex {
    // The registries only change when a device or entity does, so their identity says when to look again.
    if (!this._ix || this._regs[0] !== hass.entities || this._regs[1] !== hass.devices) {
      this._regs = [hass.entities, hass.devices];
      this._ix = kumaIndex(hass);
      this._ids = watchedOf(this._config!, this._ix);
      this.requestUpdate();
    }
    return this._ix;
  }
  protected watched(hass: HomeAssistant) { this.index(hass); return this._ids; }
  protected sections(): Section[] { return sectionsOf(this._hass!, this._config!, this.index(this._hass!), Date.now()); }
  protected get hasKuma() { return !!this._ix?.byStatus.size; }
  protected icon(s: Service) { return iconView(s, this._failed, (src) => { this._failed.add(src); this.requestUpdate(); }); }

  override connectedCallback() {
    super.connectedCallback();
    // "Down for 12 min" moves on by itself.
    this._tick = window.setInterval(() => this.requestUpdate(), 60_000);
  }
  override disconnectedCallback() { super.disconnectedCallback(); clearInterval(this._tick); }
}
