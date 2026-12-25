import { css, html, nothing, svg } from "lit";
import { state } from "lit/decorators.js";
import { gestures, runAction, type Gesture } from "../../shared/actions";
import type { HomeAssistant } from "../../shared/types";
import { buildThermostat, snapTarget, stepTarget, turnOnMode, type ThermoModel } from "../thermostat/logic";
import { FIGURE, NspCard, firstOf, nspStyles } from "./base";
import { thermoButton, thermoTicks, thermoView, type NspThermoButtonView, type NspThermostatConfig } from "./logic";

const chevron = (d: string) => html`<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d=${d}/></svg>`;

/** Built-in button icons, on the 24 px grid: outline at 1.6, detail at 1. Detail marked "draw" draws in once when the button turns on. */
const ICONS: Record<string, ReturnType<typeof svg>> = {
  // A cartridge like a Lay-Z-Spa's: a short pleated cylinder with a hole through its end cap.
  filter: svg`<path d="M6 6.5a6 2 0 1 0 12 0a6 2 0 1 0-12 0zM6 6.5v11M18 6.5v11M6 17.5a6 2 0 0 0 12 0"/><path class="d" d="M10.6 6.5a1.4 .5 0 1 0 2.8 0a1.4 .5 0 1 0-2.8 0z"/><path class="d draw" pathLength="1" d="M8.5 8.4v10.6M12 8.6v11M15.5 8.4v10.6"/>`,
  bubbles: svg`<circle class="bub" cx="9" cy="15.5" r="3.5"/><circle class="bub b2" cx="15.5" cy="9" r="2.5"/><circle class="bub b3 d" cx="16" cy="17" r="1.6"/><circle class="bub b2 d" cx="8.5" cy="6.5" r="1.4"/>`,
  lock: svg`<path class="shk" d="M8.5 11V8a3.5 3.5 0 0 1 7 0v3"/><path d="M7.5 11h9a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2z"/><path class="d" d="M12 14.5v2"/>`,
  eco: svg`<path d="M6.5 17.5C6.5 10 10.5 5 19 5c0 8.5-5 12.5-12.5 12.5z"/><path class="d draw" pathLength="1" d="M4.5 19.5L14 10"/>`,
  heat: svg`<path d="M12 3c.8 3.4 5 5.6 5 10.5a5 5 0 0 1-10 0c0-2.6 1.4-4.3 2.6-5.6.2 1.9 1 3 2.2 3.5C12.2 8.6 11.2 6 12 3z"/><path class="d draw" pathLength="1" d="M12 19.5a2 2 0 0 1-2-2c0-1.6 2-3.2 2-3.2s2 1.6 2 3.2a2 2 0 0 1-2 2z"/>`,
  power: svg`<path d="M7.4 6.6a7.5 7.5 0 1 0 9.2 0M12 3.5v7.5"/>`,
};

export class NspThermostatCard extends NspCard<NspThermostatConfig> {
  // The target scales with the card's width; the name and mode don't. Under 300 px the name goes on top with the
  // controls full width beneath it.
  static override styles = [nspStyles, css`
    ha-card.btns { min-height: 160px; }
    .row { flex: 7 1 0; min-height: 88px; display: flex; align-items: stretch; padding-right: clamp(2px, 2.2cqw, 10px); }
    .who { flex: 1; min-height: 44px; padding-left: var(--pad); text-align: left; }
    .name { font-size: 17px; font-weight: 500; }
    .sub { margin-top: clamp(3px, 1.3cqw, 6px); font-size: 15px; color: var(--quiet); }
    .sub b { color: var(--soft); font-weight: 500; }
    .ctl { flex: none; display: flex; }
    .step { flex: none; width: clamp(44px, 14.1cqw, 64px); display: grid; place-items: center; color: var(--soft); }
    .step svg { width: clamp(22px, 6.6cqw, 30px); height: clamp(22px, 6.6cqw, 30px); }
    .t { flex: none; min-width: clamp(64px, 26cqw, 118px); align-self: center; text-align: center; white-space: nowrap; font-size: ${FIGURE}; line-height: 1; font-weight: 300; letter-spacing: clamp(-1px, -.22cqw, 0px); font-variant-numeric: tabular-nums; }
    .t.heat { color: var(--heat); }
    .t.off { color: var(--quiet); }
    @container card (max-width: 299px) {
      .row { flex-direction: column; justify-content: center; gap: 2px; padding: 8px 4px 4px var(--pad); }
      .who { flex: none; padding: 0; }
      .sub { margin-top: 2px; font-size: 13px; }
      .ctl { flex: 1; max-height: 56px; margin-left: -14px; justify-content: space-between; }
      .t { flex: 1; min-width: 0; }
    }
    /* The scale: each tick is half a degree. Slide along it to change the target; the ticks are short, their target 44 px. */
    .scale { display: none; }
    @container card (min-width: 300px) {
      .tks .row { min-height: 60px; padding-top: 6px; box-sizing: border-box; }
      .scale { flex: none; display: block; position: relative; height: 44px; margin: 0 var(--pad); touch-action: pan-y; }
      .scale.live { cursor: ew-resize; }
      .scale i { position: absolute; bottom: 12px; width: 2px; height: 12px; margin-left: -1px; border-radius: 1px; background: var(--track); pointer-events: none; }
      .scale .lit, .scale .band { background: var(--tone); }
      .scale .band { opacity: .6; }
      .scale .cur { height: 20px; background: var(--soft); }
      .scale .tgt { height: 20px; width: 4px; margin-left: -2px; border-radius: 2px; background: var(--tone); }
    }
    .bar { flex: 4 1 0; min-height: 48px; display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); border-top: 1px solid var(--line); }
    .bt { display: flex; align-items: center; justify-content: center; gap: 8px; padding: 0 6px; font-size: 15px; color: var(--quiet); transition: color .3s ease-out; }
    .bt + .bt { border-left: 1px solid var(--line); }
    .bt svg, .bt ha-icon, .bt ha-state-icon { flex: none; }
    .bt ha-icon, .bt ha-state-icon { --mdc-icon-size: 22px; }
    .ic { fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; overflow: visible; }
    .ic .d { stroke-width: 1; }
    @container card (max-width: 299px) { .bt .w { display: none; } }
    /* Each says what changed, once. Nothing loops. */
    .draw { stroke-dasharray: 1; stroke-dashoffset: 1; transition: stroke-dashoffset .6s ease-out; }
    .on .draw { stroke-dashoffset: 0; }
    .bub { transition: transform .7s cubic-bezier(.3, 1.4, .5, 1); }
    .on .bub { transform: translateY(-2.5px); }
    .on .b2 { transition-delay: .08s; }
    .on .b3 { transition-delay: .16s; }
    .shk { transition: transform .35s ease-out; }
    .on .shk { transform: translateY(-2.5px); }
    @media (prefers-reduced-motion: reduce) { .bt, .draw, .bub, .shk { transition: none; } }
  `];

  static getConfigElement() { return document.createElement("nsp-thermostat-card-editor"); }
  static getStubConfig(hass?: HomeAssistant): Partial<NspThermostatConfig> { return { entity: firstOf(hass, "climate") ?? "climate.example" }; }

  private get _buttons() { return this._config?.buttons?.filter((b) => b && (b.entity || b.mode || b.preset)) ?? []; }
  /** With buttons it snaps to three grid rows (any number can be set) and the row and buttons share the height it gets. */
  override getCardSize() { return this._buttons.length ? 3 : 2; }
  override getGridOptions() { return this._buttons.length ? { columns: 12, rows: 3, min_columns: 4, min_rows: 2 } : { ...super.getGridOptions(), min_columns: 4 }; }

  @state() private _pending?: number;
  /** Buttons tapped but not yet confirmed by Home Assistant: drawn in their new state for up to 8 s. */
  @state() private _flip: Record<number, boolean> = {};
  private _flipClear: Record<number, number> = {};
  private _g = new Map<number, ReturnType<typeof gestures>>();
  private _fire = new Map<number, (g: Gesture) => void>();
  @state() private _mode?: string;
  private _send?: number;
  private _clear?: number;
  private _modeClear?: number;

  override setConfig(config: NspThermostatConfig) {
    if (!config?.entity) throw new Error("Choose a climate entity");
    super.setConfig(config);
  }
  protected watched() { return [this._config!.entity, ...this._buttons.map((b) => b.entity).filter((e): e is string => !!e)]; }
  override disconnectedCallback() {
    super.disconnectedCallback();
    // Leaving the page straight after a press still sends it.
    if (this._send) this._sendNow();
    clearTimeout(this._clear); clearTimeout(this._modeClear);
    Object.values(this._flipClear).forEach(clearTimeout);
    this._pending = undefined; this._mode = undefined; this._flip = {};
  }

  private _model(): ThermoModel { return buildThermostat(this._hass!, this._config!); }
  /** What is on show: presses win over the thermostat until it catches up. */
  private _shown(m: ThermoModel): ThermoModel {
    const mode = this._mode ?? m.mode, changed = mode !== m.mode;
    return { ...m, tgt: this._pending ?? m.tgt, mode, tone: changed ? (mode === "off" ? "off" : "idle") : m.tone };
  }

  protected override willUpdate() {
    const m = this._model();
    if (!this._send && this._pending === m.tgt) this._pending = undefined;
    if (this._mode && this._mode === m.mode) this._mode = undefined;
    // A tapped button lets go as soon as Home Assistant agrees.
    for (const k of Object.keys(this._flip)) {
      const i = Number(k), b = this._buttons[i];
      if (!b || thermoButton(this._hass!, this._config!.entity, b).on === this._flip[i]) { const { [i]: _, ...rest } = this._flip; this._flip = rest; }
    }
  }

  private _views(): NspThermoButtonView[] {
    return this._buttons.map((b, i) => { const v = thermoButton(this._hass!, this._config!.entity, b); return i in this._flip ? { ...v, on: this._flip[i] } : v; });
  }
  private _press(i: number, g: Gesture) {
    const b = this._buttons[i], v = this._views()[i];
    if (!b || !v) return;
    const set = g === "tap" ? b.tap_action : b.hold_action;
    if (set?.action) { runAction(this, this._hass!, set, v.entity); return; }
    if (g === "hold" || !v.service) { runAction(this, this._hass!, { action: "more-info" }, v.entity); return; }
    if (!v.available) return;
    this._hass!.callService(v.service.domain, v.service.service, v.service.data);
    clearTimeout(this._flipClear[i]);
    this._flip = { ...this._flip, [i]: !v.on };
    this._flipClear[i] = window.setTimeout(() => { const { [i]: _, ...rest } = this._flip; this._flip = rest; }, 8000);
  }
  /** One tap and hold reader per button, kept for the card's life. */
  private _gest(i: number) {
    this._fire.set(i, (g) => this._press(i, g));
    let g = this._g.get(i);
    if (!g) { g = gestures((x) => this._fire.get(i)?.(x), () => false); this._g.set(i, g); }
    return g;
  }
  private _icon(v: NspThermoButtonView) {
    if (ICONS[v.icon]) return html`<svg class="ic" width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">${ICONS[v.icon]}</svg>`;
    if (v.icon) return html`<ha-icon .icon=${v.icon}></ha-icon>`;
    return html`<ha-state-icon .hass=${this._hass} .stateObj=${this._hass!.states[v.entity]}></ha-state-icon>`;
  }

  private _step(dir: 1 | -1) {
    const m = this._shown(this._model());
    if (!thermoView(m).canStep) return;
    this._aim(stepTarget(m.tgt!, dir, m.step, m.min, m.max));
  }
  /** Shows a target at once and sends it when the presses or the slide stop. */
  private _aim(v: number, sliding = false) {
    this._pending = v;
    clearTimeout(this._send); clearTimeout(this._clear); this._send = undefined;
    if (sliding) return;
    this._send = window.setTimeout(() => this._sendNow(), 700);
    // Cloud thermostats can take a few seconds to report back.
    this._clear = window.setTimeout(() => { this._pending = undefined; }, 8000);
  }
  private _sendNow() {
    clearTimeout(this._send); this._send = undefined;
    if (this._pending === undefined) return;
    this._hass!.callService("climate", "set_temperature", { entity_id: this._config!.entity, temperature: this._pending });
  }

  /** Sliding moves the target by as many ticks as the finger passes, wherever it starts, so a stray touch changes nothing. */
  private _slide(e: PointerEvent) {
    const m = this._shown(this._model());
    if (e.button !== 0 || !thermoView(m).canStep) return;
    const el = e.currentTarget as HTMLElement, { per, ticks } = thermoTicks(m), px = (el.getBoundingClientRect().width || 1) / Math.max(1, ticks.length - 1);
    const x0 = e.clientX, y0 = e.clientY, from = m.tgt!;
    let sliding = false, to = from;
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - x0;
      if (!sliding) {
        if (Math.abs(dx) <= 8 || Math.abs(dx) <= Math.abs(ev.clientY - y0)) return;
        sliding = true; el.setPointerCapture?.(ev.pointerId);
      }
      to = snapTarget(from + (dx / px) * per, m.step, m.min, m.max);
      this._aim(to, true);
    };
    const end = () => {
      el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", end); el.removeEventListener("pointercancel", end);
      if (!sliding) return;
      if (to === this._model().tgt) this._pending = undefined; else this._aim(to);
    };
    el.addEventListener("pointermove", move); el.addEventListener("pointerup", end); el.addEventListener("pointercancel", end);
  }
  private _scale(m: ThermoModel) {
    const { ticks } = thermoTicks(m), last = Math.max(1, ticks.length - 1), tone = m.tone === "heat" ? "var(--heat)" : m.tone === "cool" ? "#5ac8fa" : "var(--ink)";
    return html`<div class="scale ${thermoView(m).canStep ? "live" : ""}" style="--tone:${tone}" aria-hidden="true" @pointerdown=${this._slide}>${ticks.map((t, i) =>
      html`<i class=${t.cls} style="left:${((i / last) * 100).toFixed(2)}%"></i>`)}</div>`;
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
    const m = this._shown(this._model()), v = thermoView(m);
    const bs = this._views();
    return html`<ha-card class="${bs.length ? "btns" : ""} ${this._config!.ticks ? "tks" : ""}"><div class="row">
      <button class="who" aria-label=${`${m.name}: ${v.status}. Turn ${v.on ? "off" : "on"}`} ?disabled=${!m.available} @click=${this._toggle}>
        <div class="name cut">${m.name}</div><div class="sub cut"><b>${v.status}</b>${v.now ? html` • ${v.now}` : nothing}</div></button>
      <div class="ctl">
        <button class="step" aria-label="Cooler" ?disabled=${!v.canStep} @click=${() => this._step(-1)}>${chevron("M14.500 5.500L8 12l6.500 6.500")}</button>
        <div class="t ${v.tone}">${v.target}</div>
        <button class="step" aria-label="Warmer" ?disabled=${!v.canStep} @click=${() => this._step(1)}>${chevron("M9.500 5.500L16 12l-6.500 6.500")}</button>
      </div>
    </div>${this._config!.ticks ? this._scale(m) : nothing}${bs.length ? html`<div class="bar">${bs.map((b, i) => {
      const g = this._gest(i);
      return html`<button class="bt ${b.on ? "on" : ""}" style=${b.on ? `color:${b.colour}` : ""} aria-pressed=${b.service ? String(b.on) : nothing} aria-label=${`${b.label}${b.service ? `: ${b.on ? "on" : "off"}` : ""}`}
        ?disabled=${!b.available} @pointerdown=${g.down} @pointermove=${g.move} @pointerup=${g.up} @pointercancel=${g.cancel} @pointerleave=${g.cancel} @keydown=${g.key} @contextmenu=${(e: Event) => e.preventDefault()}>
        ${this._icon(b)}<span class="w cut">${b.label}</span></button>`;
    })}</div>` : nothing}</ha-card>`;
  }
}
