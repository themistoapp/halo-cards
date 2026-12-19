import { css, html, nothing } from "lit";
import { state } from "lit/decorators.js";
import type { HomeAssistant } from "../../shared/types";
import { buildThermostat, round05, stepTarget, turnOnMode, type ThermoModel } from "../thermostat/logic";
import { NspCard, firstOf, nspStyles } from "./base";
import { thermoView, type NspThermostatConfig } from "./logic";

type Pending = { tgt?: number; low?: number; high?: number };
const chevron = (d: string) => html`<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d=${d}/></svg>`;

export class NspThermostatCard extends NspCard<NspThermostatConfig> {
  static override styles = [nspStyles, css`
    .row { flex: 1; display: flex; padding-right: 10px; }
    .who { flex: 1; padding-left: 28px; text-align: left; }
    .name { font-size: 23px; font-weight: 500; }
    .sub { margin-top: 6px; font-size: 17px; color: var(--quiet); }
    .sub b { color: var(--soft); font-weight: 500; }
    .step { flex: none; width: 64px; display: grid; place-items: center; color: var(--soft); }
    .t { flex: none; min-width: 118px; align-self: center; text-align: center; white-space: nowrap; font-size: 48px; line-height: 1; font-weight: 300; letter-spacing: -1px; font-variant-numeric: tabular-nums; }
    .t.heat { color: var(--heat); }
    .t.off { color: var(--quiet); }
  `];

  static getConfigElement() { return document.createElement("nsp-thermostat-card-editor"); }
  static getStubConfig(hass?: HomeAssistant): Partial<NspThermostatConfig> { return { entity: firstOf(hass, "climate") ?? "climate.example" }; }

  @state() private _pending?: Pending;
  @state() private _mode?: string;
  private _send?: number;
  private _clear?: number;
  private _modeClear?: number;

  override setConfig(config: NspThermostatConfig) {
    if (!config?.entity) throw new Error("Choose a climate entity");
    super.setConfig(config);
  }
  protected watched() { return [this._config!.entity]; }
  override disconnectedCallback() {
    super.disconnectedCallback();
    // Leaving the page straight after a press still sends it.
    if (this._send) this._sendNow();
    clearTimeout(this._clear); clearTimeout(this._modeClear);
    this._pending = undefined; this._mode = undefined;
  }

  private _model(): ThermoModel { return buildThermostat(this._hass!, this._config!); }
  /** What is on show: presses win over the thermostat until it catches up. */
  private _shown(m: ThermoModel): ThermoModel {
    const mode = this._mode ?? m.mode, changed = mode !== m.mode;
    return { ...m, ...this._pending, mode, tone: changed ? (mode === "off" ? "off" : "idle") : m.tone };
  }

  protected override willUpdate() {
    const m = this._model(), p = this._pending;
    if (p && !this._send && p.tgt === m.tgt && (p.low === undefined || (p.low === m.low && p.high === m.high))) this._pending = undefined;
    if (this._mode && this._mode === m.mode) this._mode = undefined;
  }

  private _step(dir: 1 | -1) {
    const m = this._shown(this._model());
    if (!thermoView(m).canStep) return;
    if (m.range) {
      const d = Math.min(Math.max(dir * m.step, m.min - m.low!), m.max - m.high!);
      this._pending = { low: round05(m.low! + d), high: round05(m.high! + d) };
    } else this._pending = { tgt: stepTarget(m.tgt!, dir, m.step, m.min, m.max) };
    clearTimeout(this._send); clearTimeout(this._clear);
    this._send = window.setTimeout(() => this._sendNow(), 700);
    // Cloud thermostats can take a few seconds to report back.
    this._clear = window.setTimeout(() => { this._pending = undefined; }, 8000);
  }
  private _sendNow() {
    clearTimeout(this._send); this._send = undefined;
    const p = this._pending;
    if (!p) return;
    this._hass!.callService("climate", "set_temperature", { entity_id: this._config!.entity, ...(p.tgt !== undefined ? { temperature: p.tgt } : { target_temp_low: p.low, target_temp_high: p.high }) });
  }

  private _toggle() {
    const m = this._shown(this._model());
    if (!m.available) return;
    const next = m.mode === "off" ? turnOnMode(m.modes.map((x) => x.id)) : "off";
    if (!next) return;
    clearTimeout(this._send); clearTimeout(this._clear); clearTimeout(this._modeClear);
    this._send = undefined; this._pending = undefined; this._mode = next;
    this._modeClear = window.setTimeout(() => { this._mode = undefined; }, 8000);
    this._hass!.callService("climate", "set_hvac_mode", { entity_id: this._config!.entity, hvac_mode: next });
  }

  override render() {
    const m = this._shown(this._model()), v = thermoView(m, this._hass!.states[this._config!.entity]?.attributes.current_temperature);
    return html`<ha-card><div class="row">
      <button class="who" aria-label=${`${m.name}: ${v.status}. Turn ${v.on ? "off" : "on"}`} ?disabled=${!m.available} @click=${this._toggle}>
        <div class="name cut">${m.name}</div><div class="sub cut"><b>${v.status}</b>${v.now ? html` • ${v.now}` : nothing}</div></button>
      <button class="step" aria-label="Cooler" ?disabled=${!v.canStep} @click=${() => this._step(-1)}>${chevron("M14.500 5.500L8 12l6.500 6.500")}</button>
      <div class="t ${v.tone}">${v.target}</div>
      <button class="step" aria-label="Warmer" ?disabled=${!v.canStep} @click=${() => this._step(1)}>${chevron("M9.500 5.500L16 12l-6.500 6.500")}</button>
    </div></ha-card>`;
  }
}
