import { css, html, nothing } from "lit";
import { repeat } from "lit/directives/repeat.js";
import { gestures, runAction, type Gesture } from "../../shared/actions";
import { clock } from "../../shared/format";
import type { HomeAssistant } from "../../shared/types";
import { fireMoreInfo } from "../../shared/util";
import { NspCard, firstOf, nameOf, nspStyles } from "./base";
import { camerasOf, chipsOf, firedInHistory, firedNow, stillUrl, triggerKey, triggersOf, type Fired, type HistRow, type NspCamera, type NspCameraConfig, type NspTrigger } from "./camera-logic";

const LOAD_TIMEOUT = 15_000;

/** Home Assistant loads its video player only with a card that uses it, so ask for one. */
let player: Promise<boolean> | undefined;
function loadPlayer(entity: string): Promise<boolean> {
  if (customElements.get("ha-camera-stream")) return Promise.resolve(true);
  return (player ??= (async () => {
    const helpers = await (window as unknown as { loadCardHelpers?: () => Promise<{ createCardElement(c: object): HTMLElement }> }).loadCardHelpers?.();
    helpers?.createCardElement({ type: "picture-entity", entity, camera_view: "live" });
    return Promise.race([customElements.whenDefined("ha-camera-stream").then(() => true), new Promise<boolean>((r) => setTimeout(() => r(false), 10_000))]);
  })().catch(() => false).then((ok) => { if (!ok) player = undefined; return ok; }));
}

/** A camera as stills that go live on a tap, over what it last detected. With several, it turns to the one that has just triggered. */
export class NspCameraCard extends NspCard<NspCameraConfig> {
  static override styles = [nspStyles, css`
    ha-card { container-type: inline-size; }
    .view { position: relative; flex: 1; min-height: 0; display: flex; }
    .pic { position: relative; flex: 1; min-width: 0; overflow: hidden; background: #111112; cursor: pointer; touch-action: manipulation; -webkit-tap-highlight-color: transparent; }
    .pic:focus-visible { outline: var(--halo-focus, 0px) solid var(--ink); outline-offset: -3px; }
    .pic img, .pic ha-camera-stream { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; pointer-events: none; }
    .pic ha-camera-stream { display: flex; align-items: center; justify-content: center; overflow: hidden; }
    .pic.contain img { object-fit: contain; }
    .msg { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; padding: 0 20px; color: var(--quiet); text-align: center; }
    .tabs { position: absolute; top: 0; left: 0; right: 0; display: flex; padding: 4px; pointer-events: none; }
    .tab { flex: 0 1 auto; padding: 4px; font-size: 14px; font-weight: 500; pointer-events: auto; }
    .tab.one { pointer-events: none; }
    .tab span { display: flex; align-items: center; gap: 7px; height: 32px; padding: 0 12px; border-radius: 6px; background: rgba(17, 17, 18, .72); color: var(--ink); }
    .tab b { font-weight: 500; min-width: 0; }
    .tab.on:not(.one) span { background: var(--ink); color: #111; }
    .tab i { flex: none; width: 8px; height: 8px; border-radius: 50%; background: var(--heat); }
    .live { position: absolute; right: 8px; bottom: 8px; height: 26px; padding: 0 10px; display: flex; align-items: center; gap: 6px; border-radius: 6px; background: rgba(17, 17, 18, .72); font-size: 13px; font-weight: 500; pointer-events: none; }
    .live i { width: 8px; height: 8px; border-radius: 50%; background: #ff5a52; }
    .again { position: absolute; right: 0; bottom: 0; padding: 8px; font-size: 13px; font-weight: 500; font-variant-numeric: tabular-nums; }
    .again span { display: flex; align-items: center; gap: 6px; height: 32px; padding: 0 10px; border-radius: 6px; background: rgba(17, 17, 18, .72); }
    .again svg { width: 18px; height: 18px; fill: currentColor; }
    .chips { flex: none; display: flex; height: 72px; }
    .chip { flex: 1 1 auto; display: flex; align-items: center; justify-content: center; gap: 8px; padding: 0 7px; text-align: left; color: var(--quiet); }
    .chip + .chip { border-left: 1px solid var(--line); }
    .chip ha-icon { flex: none; width: 26px; height: 26px; --mdc-icon-size: 26px; display: block; }
    .chip.seen ha-icon { color: var(--c); }
    .chip .x { min-width: 0; display: flex; flex-direction: column; gap: 2px; }
    .chip .n { font-size: 15px; font-weight: 500; }
    .chip.seen .n { color: var(--ink); }
    .chip .t { font-size: 13px; }
    .chip.now { background: #2b2b2d; }
    .chip.now .t { color: var(--c); }
    .tile .chips { height: 44px; }
    .tile .chip { gap: 8px; }
    .tile .chip ha-icon { width: 22px; height: 22px; --mdc-icon-size: 22px; }
    .tile .chip .n { display: none; }
    .tile .chip .t { font-size: 14px; }
    .tile .chip.seen .t { color: var(--ink); }
    /* Half a dashboard column: the two latest. */
    @container (max-width: 300px) { .chip:nth-child(n + 3) { display: none; } .tab span { padding: 0 9px; } }
  `];

  static getConfigElement() { return document.createElement("nsp-camera-card-editor"); }
  static getStubConfig(hass?: HomeAssistant): Partial<NspCameraConfig> { return { cameras: [{ entity: firstOf(hass, "camera") ?? "camera.driveway" }] }; }

  private _cams: NspCamera[] = [];
  private _base = 0;
  private _focus?: { cam: number; until: number };
  private _fired = new Map<string, Fired[]>();
  private _seen = new Map<string, Fired | undefined>();
  private _loadedFor?: string;
  private _auto?: { reg: unknown; count: number; list: NspTrigger[][] };
  private _img?: HTMLImageElement;
  private _imgFor?: string;
  private _imgAt = 0;
  private _failedFor?: string;
  private _loading?: { img: HTMLImageElement; cam: string; at: number };
  private _lastTry = 0;
  private _shape = new Map<string, number>();
  private _live?: { cam: number; until: number };
  private _liveState: "loading" | "ready" | "failed" = "loading";
  private _tick?: number;
  private _drawn = 0;
  private _gest = gestures((g) => this._act(g), () => false);
  private _onVisible = () => { if (document.hidden) this._stopLive(); else this._beat(); };

  override setConfig(config: NspCameraConfig) {
    const cams = camerasOf(config ?? ({ type: "" } as NspCameraConfig));
    if (!cams.length) throw new Error("Choose a camera (cameras)");
    super.setConfig(config);
    this._cams = cams;
    this._auto = undefined;
    this._base = Math.min(this._base, cams.length - 1);
    this._focus = undefined;
    this._stopLive();
  }
  protected watched(hass: HomeAssistant) { return [...this._cams.map((c) => c.entity), ...this._triggers(hass).flat().map((t) => t.entity)]; }
  override getCardSize() { return this._height / 50; }
  override getGridOptions(): Record<string, unknown> { return { columns: 12, rows: "auto", min_columns: 6, min_rows: 3 }; }
  private get _height() { return this._config?.layout === "tile" ? 216 : 328; }

  /** Each camera's triggers. Found ones are looked up again only when Home Assistant's entities change. */
  private _triggers(hass: HomeAssistant): NspTrigger[][] {
    const count = Object.keys(hass.states).length;
    if (!this._auto || this._auto.reg !== hass.entities || this._auto.count !== count)
      this._auto = { reg: hass.entities, count, list: this._cams.map((c) => triggersOf(hass, c, !!this._config?.plates)) };
    return this._auto.list;
  }
  private get _shown() {
    if (this._live) return this._live.cam;
    return this._focus && this._focus.until > Date.now() ? this._focus.cam : this._base;
  }

  override connectedCallback() {
    super.connectedCallback();
    this._tick = window.setInterval(() => this._beat(), 1000);
    document.addEventListener("visibilitychange", this._onVisible);
  }
  override disconnectedCallback() {
    super.disconnectedCallback();
    clearInterval(this._tick);
    document.removeEventListener("visibilitychange", this._onVisible);
    if (this._loading) { this._loading.img.src = ""; this._loading = undefined; }
    this._stopLive();
  }

  /** Once a second: end a timed-out live view or focus, fetch the next still when it's due, and keep "12 min" right. Mostly it does nothing. */
  private _beat() {
    if (!this._config || !this._hass || document.hidden) return;
    const now = Date.now();
    if (this._live && this._live.until <= now) this._stopLive();
    if (this._focus && this._focus.until <= now) {
      // Stay while whatever triggered it is still there.
      if (this._active(this._focus.cam)) this._focus.until = now + 5000;
      else { this._focus = undefined; this.requestUpdate(); }
    }
    if (now - this._drawn > 30_000) this.requestUpdate();
    this._still(now);
  }
  private _active(cam: number) { return (this._auto?.list[cam] ?? []).some((t) => this._seen.get(`${cam}|${triggerKey(t)}`)?.active); }

  /** Loads the next still beside the one showing and swaps it in when it has arrived, so the picture never blinks. */
  private _still(now: number) {
    const cam = this._cams[this._shown], id = cam.entity, s = this._hass!.states[id];
    if (this._live && this._imgFor === id) return;
    if (this._loading && (this._loading.cam !== id || now - this._loading.at > LOAD_TIMEOUT)) { this._loading.img.src = ""; this._loading = undefined; }
    if (this._loading || !s || s.state === "unavailable") return;
    const wait = Math.max(1, this._config!.refresh ?? 60);
    if ((this._imgFor === id || this._failedFor === id) && now - this._lastTry < wait * 1000) return;
    const ratio = this._shape.get(id), w = Math.min(1280, Math.round((this.clientWidth || 456) * (window.devicePixelRatio || 1)));
    const url = stillUrl(s, now, ratio ? { w, h: Math.round(w / ratio) } : undefined);
    if (!url) return;
    this._lastTry = now;
    const img = new Image();
    this._loading = { img, cam: id, at: now };
    img.alt = "";
    img.onload = () => {
      if (this._loading?.img !== img) return;
      this._loading = undefined; this._failedFor = undefined;
      if (img.naturalHeight) this._shape.set(id, img.naturalWidth / img.naturalHeight);
      this._img = img; this._imgFor = id; this._imgAt = Date.now();
      this.requestUpdate();
    };
    img.onerror = () => {
      if (this._loading?.img !== img) return;
      this._loading = undefined; this._failedFor = id;
      this.requestUpdate();
    };
    img.src = url;
  }

  override willUpdate() {
    const hass = this._hass!, cfg = this._config!, lists = this._triggers(hass), now = Date.now();
    this._drawn = now;
    const all = lists.flat(), hours = cfg.hours ?? 72, key = `${all.map(triggerKey).join("|")}@${hours}`;
    if (this._loadedFor !== key) {
      this._loadedFor = key;
      this._fired = new Map();
      this._seen = new Map();
      if (all.length) void this._load(hass, all, hours, key);
    }
    lists.forEach((list, cam) => list.forEach((t) => {
      const k = triggerKey(t), sk = `${cam}|${k}`, f = firedNow(t, hass.states[t.entity]), first = !this._seen.has(sk), before = this._seen.get(sk);
      this._seen.set(sk, f);
      const past = this._fired.get(k) ?? [];
      if (f) this._fired.set(k, [...past.filter((x) => x.t !== f.t).map((x) => ({ ...x, active: false })), f]);
      else if (before?.active) this._fired.set(k, past.map((x) => ({ ...x, active: false })));
      // Turn to it when it goes off while the card is showing, or is still going when the card opens.
      const fresh = f && (first ? f.active : f.t !== before?.t && (f.active || now - f.t < 60_000));
      if (fresh && cfg.auto_focus !== false && this._cams.length > 1 && !this._live) this._focus = { cam, until: now + (cfg.focus_seconds ?? 60) * 1000 };
    }));
  }
  override updated() { if (!document.hidden && this.isConnected) this._still(Date.now()); }

  /** When each trigger last went off before the card opened, from the recorder. */
  private async _load(hass: HomeAssistant, all: NspTrigger[], hours: number, key: string) {
    const now = Date.now();
    try {
      const res = await hass.callWS<Record<string, HistRow[]>>({
        type: "history/history_during_period",
        start_time: new Date(now - hours * 3600e3).toISOString(),
        end_time: new Date(now).toISOString(),
        entity_ids: [...new Set(all.map((t) => t.entity))],
        minimal_response: false,
        no_attributes: !all.some((t) => t.entity.startsWith("event.")),
        significant_changes_only: false,
      });
      if (this._loadedFor !== key) return;
      for (const t of all) {
        const k = triggerKey(t), live = this._fired.get(k) ?? [], from = live.length ? Math.min(...live.map((f) => f.t)) : Infinity;
        this._fired.set(k, [...firedInHistory(t, res?.[t.entity] ?? []).filter((f) => f.t < from), ...live]);
      }
      this.requestUpdate();
    } catch { /* no recorder: show what goes off from now on */ }
  }

  private _act(g: Gesture) {
    const cam = this._cams[this._shown].entity, own = g === "tap" ? this._config!.tap_action : this._config!.hold_action;
    if (own?.action) return runAction(this, this._hass!, own, cam);
    if (g === "hold") return runAction(this, this._hass!, { action: "more-info" }, cam);
    if (this._live) this._stopLive(); else this._goLive();
  }
  private _goLive() {
    const cam = this._shown, id = this._cams[cam].entity, s = this._hass!.states[id], secs = this._config!.live_seconds ?? 60;
    if (!s || s.state === "unavailable") return;
    const live = (this._live = { cam, until: secs > 0 ? Date.now() + secs * 1000 : Infinity });
    this._liveState = "loading";
    this.requestUpdate();
    void loadPlayer(id).then((ok) => { if (this._live === live) { this._liveState = ok ? "ready" : "failed"; this.requestUpdate(); } });
  }
  private _stopLive() {
    if (!this._live) return;
    this._live = undefined;
    this._lastTry = 0;
    this.requestUpdate();
  }
  private _pick(cam: number) {
    this._stopLive();
    this._base = cam;
    this._focus = undefined;
    this.requestUpdate();
  }

  /** A new still now, whatever is left of the wait. */
  private _again() {
    this._lastTry = 0;
    this._still(Date.now());
    this.requestUpdate();
  }

  private _picture(cam: NspCamera, name: string) {
    const s = this._hass!.states[cam.entity], has = this._imgFor === cam.entity;
    if (!s) return html`<div class="msg">${cam.entity} wasn't found</div>`;
    if (s.state === "unavailable") return html`<div class="msg">${name} is offline</div>`;
    return html`${has ? this._img : html`<div class="msg">${this._failedFor === cam.entity ? "No picture from the camera" : "Loading…"}</div>`}
      ${this._live && this._liveState === "ready" ? html`<ha-camera-stream .hass=${this._hass} .stateObj=${s} .fitMode=${this._config!.fit === "contain" ? "contain" : "cover"} muted></ha-camera-stream>` : nothing}
      ${this._live ? html`<div class="live">${this._liveState === "ready" ? html`<i></i>Live` : this._liveState === "loading" ? "Loading video…" : "Video couldn't load"}</div>` : nothing}`;
  }

  override render() {
    const hass = this._hass!, cfg = this._config!, shown = this._shown, cam = this._cams[shown], st = hass.states[cam.entity], many = this._cams.length > 1;
    const label = (c: NspCamera) => c.name || nameOf(hass.states[c.entity], c.entity);
    const chips = chipsOf(hass, cfg, this._auto!.list[shown], this._fired), g = this._gest;
    return html`<ha-card class=${cfg.layout === "tile" ? "tile" : ""} style="min-height:${this._height}px">
      <div class="view"><div class="pic ${cfg.fit === "contain" ? "contain" : ""}" role="button" tabindex="0" aria-label=${`${label(cam)}, ${this._live ? "stop live video" : "watch live"}`}
        @pointerdown=${g.down} @pointermove=${g.move} @pointerup=${g.up} @pointercancel=${g.cancel} @pointerleave=${g.cancel} @keydown=${g.key} @contextmenu=${(e: Event) => e.preventDefault()}>
        ${this._picture(cam, label(cam))}
      </div>
      ${this._live || !st || st.state === "unavailable" ? nothing : html`<button class="again" aria-label="New picture" ?disabled=${!!this._loading} @click=${() => this._again()}>
        <span>${this._imgFor === cam.entity ? clock(this._imgAt) : nothing}<svg viewBox="0 0 24 24"><path d="M17.65 6.35A7.96 7.96 0 0 0 12 4a8 8 0 1 0 7.73 10h-2.08A6 6 0 1 1 12 6c1.66 0 3.14.69 4.22 1.78L13 11h7V4z"/></svg></span></button>`}</div>
      <div class="tabs">${this._cams.map((c, i) => html`<button class="tab ${i === shown ? "on" : ""} ${many ? "" : "one"}" tabindex=${many ? 0 : -1} aria-pressed=${i === shown ? "true" : "false"} @click=${() => many && this._pick(i)}>
        <span><b class="cut">${label(c)}</b>${this._active(i) ? html`<i></i>` : nothing}</span></button>`)}</div>
      ${chips.length ? html`<div class="chips">${repeat(chips, (c) => c.key, (c) => html`
        <button class="chip ${c.t ? "seen" : ""} ${c.active ? "now" : ""}" style=${`--c:${c.colour}`} aria-label=${`${c.name}, ${c.t ? c.ago : "not seen lately"}`} @click=${() => fireMoreInfo(this, c.entity)}>
          <ha-icon .icon=${c.icon}></ha-icon><span class="x"><span class="n cut">${c.name}</span><span class="t cut">${c.ago}</span></span>
        </button>`)}</div>` : nothing}
    </ha-card>`;
  }
}
