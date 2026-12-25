import { afterEach, describe, expect, it, vi } from "vitest";
import "../src/index";
import { buildMedia } from "../src/cards/media/logic";
import { batteryText, lightTile, mediaLine, motionText, partAction, plateAgo, plateHit, plateRows, presetsOf, thermoButton, thermoTicks, thermoView, updateView, vehicleLook } from "../src/cards/nsp/logic";
import { VERSION } from "../src/version";
import { nspEntityView } from "../src/cards/nsp/entity-logic";
import { compassPoint, stationState, weatherRows, withStation } from "../src/cards/nsp/weather-logic";
import { FITTING_NAMES, LIGHT_ICONS, fittingOf, glowStrength } from "../src/cards/nsp/light-icons";
import { buildThermostat } from "../src/cards/thermostat/logic";
import { ent, hassOf } from "./helpers";

const FEATS = 1 | 4 | 16 | 32 | 512 | 16384;
const player = (state = "playing", extra = {}) => ent("media_player.lounge", state, { friendly_name: "Lounge", supported_features: FEATS, media_title: "Song", media_artist: "Artist", media_duration: 200, media_position: 50, volume_level: 0.3, ...extra });
const favs = ent("sensor.sonos_favorites", "3", { items: { "FV:2/1": "Radio 6", "FV:2/2": "Morning Mix", "FV:2/3": "Focus" } });
const climate = (state = "heat", extra = {}) => ent("climate.nest", state, { friendly_name: "Nest", hvac_modes: ["heat", "off"], hvac_action: "heating", current_temperature: 19.8, temperature: 20.5, min_temp: 9, max_temp: 32, target_temp_step: 0.5, ...extra });

async function mount(tag: string, cfg: object, list: ReturnType<typeof ent>[]) {
  const calls: unknown[][] = [];
  const el = document.createElement(tag) as any;
  const hass = (l: typeof list) => ({ ...hassOf(l), callService: async (...a: unknown[]) => { calls.push(a); }, callWS: async () => ({ children: [] }) });
  el.setConfig({ type: `custom:${tag}`, ...cfg });
  el.hass = hass(list);
  document.body.append(el);
  await el.updateComplete;
  const $ = (s: string) => el.shadowRoot.querySelector(s) as HTMLElement;
  return { el, calls, $, all: (s: string) => [...el.shadowRoot.querySelectorAll(s)] as HTMLElement[], update: async (l: typeof list) => { el.hass = hass(l); await el.updateComplete; } };
}
afterEach(() => { document.body.innerHTML = ""; vi.useRealTimers(); });

describe("NSP media", () => {
  const line = (s: ReturnType<typeof ent>) => mediaLine(buildMedia(hassOf([s]), { type: "x", entity: "media_player.lounge" })!, "Lounge");
  it("writes the line under the title", () => {
    expect(line(player())).toEqual({ title: "Song", who: "Artist", where: "Playing on Lounge" });
    expect(line(player("paused")).where).toBe("Paused on Lounge");
    expect(line(player("playing", { media_artist: undefined, media_duration: undefined })).who).toBe("Live");
    expect(line(ent("media_player.lounge", "idle", {}))).toEqual({ title: "Nothing playing", where: "Lounge" });
  });
  it("shows progress for a song and not for a live stream", async () => {
    const c = await mount("nsp-media-card", { entity: "media_player.lounge" }, [player()]);
    expect(c.$(".bar i").style.transform).toBe("scaleX(0.2500)");
    await c.update([player("playing", { media_duration: undefined })]);
    expect(c.$(".bar")).toBeNull();
  });
  it("sends transport and volume", async () => {
    const c = await mount("nsp-media-card", { entity: "media_player.lounge" }, [player()]);
    c.$('[aria-label="Pause"]').click(); c.$('[aria-label="Next"]').click();
    const input = c.$("input") as HTMLInputElement;
    input.value = "45"; input.dispatchEvent(new Event("change"));
    expect(c.calls).toEqual([["media_player", "media_play_pause", { entity_id: "media_player.lounge" }], ["media_player", "media_next_track", { entity_id: "media_player.lounge" }], ["media_player", "volume_set", { entity_id: "media_player.lounge", volume_level: 0.45 }]]);
  });
  it("doesn't redraw for other entities", async () => {
    const p = player(), c = await mount("nsp-media-card", { entity: "media_player.lounge" }, [p]);
    const spy = vi.spyOn(c.el, "render");
    await c.update([p, ent("sensor.other", "1")]);
    expect(spy).not.toHaveBeenCalled();
  });
});

describe("NSP media presets", () => {
  const cfg = { type: "x", entity: "media_player.lounge" };
  it("picks favourites by name or id, in order", () => {
    expect(presetsOf(hassOf([favs]), { ...cfg, presets: ["Focus", "FV:2/1", "Gone"] }).map((p) => p.name)).toEqual(["Focus", "Radio 6"]);
    expect(presetsOf(hassOf([favs]), cfg)).toHaveLength(3);
  });
  it("plays a favourite and outlines it for 10 seconds", async () => {
    const c = await mount("nsp-media-presets-card", cfg, [player(), favs]);
    vi.useFakeTimers();
    c.all("button")[1].click(); await c.el.updateComplete;
    expect(c.calls[0]).toEqual(["media_player", "play_media", { entity_id: "media_player.lounge", media_content_id: "FV:2/2", media_content_type: "favorite_item_id" }]);
    expect(c.$(".on").textContent).toContain("Morning Mix");
    vi.advanceTimersByTime(10_000); await c.el.updateComplete;
    expect(c.$(".on")).toBeNull();
  });
});

describe("NSP light presets", () => {
  it("runs a scene and lights it for 10 seconds", async () => {
    const c = await mount("nsp-light-presets-card", { scenes: ["scene.a", "scene.b"] }, [ent("scene.a", "unknown"), ent("scene.b", "unknown")]);
    expect(c.$(".on")).toBeNull();
    vi.useFakeTimers();
    c.all("button")[0].click(); await c.el.updateComplete;
    expect(c.calls).toEqual([["scene", "turn_on", { entity_id: "scene.a" }]]);
    vi.advanceTimersByTime(9900); await c.el.updateComplete;
    expect(c.all("button")[0].className).toBe("on");
    vi.advanceTimersByTime(200); await c.el.updateComplete;
    expect(c.$(".on")).toBeNull();
  });
});

describe("NSP thermostat", () => {
  const view = (s: ReturnType<typeof ent>) => thermoView(buildThermostat(hassOf([s]), { type: "x", entity: "climate.nest" }));
  it("is orange only while heating", () => {
    expect(view(climate())).toMatchObject({ status: "Heat", target: "20.5°", now: "20.0°", tone: "heat", canStep: true });
    expect(view(climate("heat", { hvac_action: "idle" }))).toMatchObject({ status: "Heat", tone: "on" });
    expect(view(climate("off", { hvac_action: "off", temperature: null }))).toMatchObject({ status: "Off", target: "–", tone: "off", canStep: false });
    expect(view(climate("unavailable"))).toMatchObject({ status: "Unavailable", canStep: false });
  });
  it("shows temperatures to the nearest half degree", () => {
    expect(view(climate("heat", { current_temperature: 19.2, temperature: 20.6 }))).toMatchObject({ now: "19.0°", target: "20.5°" });
    expect(view(climate("heat", { temperature: 20.5, target_temp_step: 1 })).target).toBe("20.5°");
    expect(view(climate("heat", { temperature: 21, target_temp_step: 1 })).target).toBe("21°");
  });
  it("sends several presses once", async () => {
    const c = await mount("nsp-thermostat-card", { entity: "climate.nest" }, [climate()]);
    vi.useFakeTimers();
    c.$('[aria-label="Warmer"]').click(); c.$('[aria-label="Warmer"]').click();
    vi.advanceTimersByTime(700);
    expect(c.calls).toEqual([["climate", "set_temperature", { entity_id: "climate.nest", temperature: 21.5 }]]);
  });
  it("sends a press when the card goes away first", async () => {
    const c = await mount("nsp-thermostat-card", { entity: "climate.nest" }, [climate()]);
    c.$('[aria-label="Cooler"]').click(); c.el.remove();
    expect(c.calls).toEqual([["climate", "set_temperature", { entity_id: "climate.nest", temperature: 20 }]]);
  });
  it("turns off and on from the name", async () => {
    const c = await mount("nsp-thermostat-card", { entity: "climate.nest" }, [climate()]);
    c.$(".who").click(); await c.el.updateComplete;
    expect(c.$(".sub").textContent).toContain("Off");
    await c.update([climate("off", { hvac_action: "off" })]);
    c.$(".who").click();
    expect(c.calls.map((x) => (x[2] as any).hvac_mode)).toEqual(["off", "heat"]);
    await c.el.updateComplete;
    expect(c.$(".sub b").textContent).toBe("Heat");
    expect(c.$(".t").className).not.toContain("heat");
  });
});

describe("NSP thermostat buttons", () => {
  const spa = [climate("heat", { preset_modes: ["none", "eco"], preset_mode: "none" }), ent("switch.spa_filter", "on", { friendly_name: "Spa filter" }),
    ent("switch.spa_bubbles", "off", { friendly_name: "Spa bubbles" }), ent("lock.spa_panel", "locked", { friendly_name: "Spa panel" }), ent("binary_sensor.spa_heater", "on", { friendly_name: "Heater" })];
  const btn = (b: object, l = spa) => thermoButton(hassOf(l), "climate.nest", b);
  it("works out what each kind of button shows and does", () => {
    expect(btn({ entity: "switch.spa_filter" })).toMatchObject({ label: "Spa filter", icon: "filter", on: true, colour: "#5ac8fa", service: { domain: "homeassistant", service: "toggle" } });
    expect(btn({ entity: "switch.spa_bubbles", name: "Bubbles" })).toMatchObject({ label: "Bubbles", icon: "bubbles", on: false });
    expect(btn({ entity: "lock.spa_panel" })).toMatchObject({ label: "Locked", icon: "lock", on: false, service: { domain: "lock", service: "unlock" } });
    expect(btn({ entity: "lock.spa_panel" }, [ent("lock.spa_panel", "unlocked")])).toMatchObject({ label: "Unlocked", on: true, colour: "#ff8a3d", service: { service: "lock" } });
    expect(btn({ entity: "binary_sensor.spa_heater" }).service).toBeUndefined();
    expect(btn({ preset: "eco" })).toMatchObject({ label: "Eco", icon: "eco", on: false, colour: "#4cd964", service: { domain: "climate", service: "set_preset_mode", data: { entity_id: "climate.nest", preset_mode: "eco" } } });
    expect(btn({ preset: "eco" }, [climate("heat", { preset_modes: ["none", "eco"], preset_mode: "eco" })]).service!.data.preset_mode).toBe("none");
    expect(btn({ mode: "heat" })).toMatchObject({ label: "Heat", icon: "heat", on: true, service: { service: "set_hvac_mode", data: { hvac_mode: "off" } } });
    expect(btn({ mode: "heat" }, [climate("off")]).service!.data.hvac_mode).toBe("heat");
    expect(btn({ entity: "switch.spa_filter", icon: "mdi:pump", colour: "green" })).toMatchObject({ icon: "mdi:pump", colour: "#4cd964" });
  });
  it("draws a row of buttons only when there are some, and snaps to three grid rows", async () => {
    const plain = await mount("nsp-thermostat-card", { entity: "climate.nest" }, spa);
    expect(plain.$(".bar")).toBeNull();
    expect(plain.el.getGridOptions().rows).toBe("auto");
    const c = await mount("nsp-thermostat-card", { entity: "climate.nest", buttons: [{ entity: "switch.spa_filter" }, { entity: "lock.spa_panel" }, { preset: "eco" }, {}] }, spa);
    expect(c.all(".bt").map((b) => b.textContent!.trim())).toEqual(["Spa filter", "Locked", "Eco"]);
    expect(c.el.getGridOptions()).toMatchObject({ rows: 3 });
    expect(c.all(".bt")[0].className).toContain("on");
  });
  it("taps switch straight away and holds open more-info", async () => {
    const c = await mount("nsp-thermostat-card", { entity: "climate.nest", buttons: [{ preset: "eco" }, { entity: "binary_sensor.spa_heater" }] }, spa);
    vi.useFakeTimers();
    const press = (el: HTMLElement, ms = 0) => { el.dispatchEvent(new PointerEvent("pointerdown", { button: 0 })); vi.advanceTimersByTime(ms); el.dispatchEvent(new PointerEvent("pointerup")); };
    press(c.all(".bt")[0]);
    expect(c.calls).toEqual([["climate", "set_preset_mode", { entity_id: "climate.nest", preset_mode: "eco" }]]);
    await c.el.updateComplete;
    expect(c.all(".bt")[0].getAttribute("aria-pressed")).toBe("true");
    const info = vi.fn(); c.el.addEventListener("hass-more-info", info);
    press(c.all(".bt")[0], 600);
    press(c.all(".bt")[1]);
    expect(info).toHaveBeenCalledTimes(2);
    expect(c.calls).toHaveLength(1);
  });
});

describe("NSP light", () => {
  const light = (id: string, state = "on", extra = {}) => ent(id, state, { friendly_name: id.split(".")[1], supported_color_modes: ["color_temp"], color_mode: "color_temp", color_temp_kelvin: 2700, brightness: 163, ...extra });
  const press = (el: HTMLElement, type: string, x = 10) => el.dispatchEvent(new PointerEvent(type, { button: 0, clientX: x, clientY: 10, bubbles: true }));

  it("reads a light into a tile", () => {
    const t = lightTile(hassOf([light("light.pendants")]), { entity: "light.pendants", fitting: "pendant" });
    expect(t).toMatchObject({ name: "pendants", fitting: "pendant", on: true, dimmable: true, pct: 64, level: "64%", label: "pendants, Warm · 64%" });
    expect(lightTile(hassOf([light("light.a", "off")]), { entity: "light.a" }).level).toBe("Off");
    expect(lightTile(hassOf([light("light.a", "on", { supported_color_modes: ["onoff"] })]), { entity: "light.a" }).level).toBe("On");
    expect(lightTile(hassOf([]), { entity: "light.a" }).level).toBe("Unavailable");
  });
  it("takes the other cards' fitting names", () => {
    expect(fittingOf("bar")).toBe("stick");
    expect(fittingOf("tape")).toBe("strip");
    expect(fittingOf("strip_v")).toBe("strip_v");
    expect(fittingOf("Spot")).toBe("spot");
    expect(fittingOf("nonsense")).toBe("bulb");
  });
  it("draws each fitting in two weights with its glow where the light comes out", async () => {
    const c = await mount("nsp-light-card", { entity: "light.pendants", fitting: "cylinder" }, [light("light.pendants")]);
    const paths = c.all(".lic path");
    expect(paths.length).toBe(2);
    expect(paths[1].getAttribute("stroke-width")).toBe("1");
    const glo = c.$(".glo") as HTMLElement;
    expect(parseFloat(glo.style.top)).toBeGreaterThan(20); // below the tube's open bottom (the icon is 30 px), not around the whole icon
    expect(c.$(".tile").getAttribute("style")).toContain("--gl:0.71");
    expect(glowStrength(0)).toBe("0.45");
    expect(glowStrength(100)).toBe("0.85");
    for (const f of FITTING_NAMES) expect(LIGHT_ICONS[f].glows.length, f).toBeGreaterThan(0);
  });
  it("switches on tap and dims on a sideways slide", async () => {
    const c = await mount("nsp-light-card", { entity: "light.pendants", fitting: "pendant" }, [light("light.pendants")]);
    const tile = c.$(".tile");
    expect(tile.className).toContain("lit");
    expect(c.$(".lvl").textContent).toBe("64%");
    press(tile, "pointerdown"); press(tile, "pointerup");
    expect(c.calls.at(-1)).toEqual(["light", "toggle", { entity_id: "light.pendants" }]);
    Object.defineProperty(tile, "getBoundingClientRect", { value: () => ({ width: 200, left: 0 }) });
    press(tile, "pointerdown", 10); press(tile, "pointermove", 50); press(tile, "pointerup", 50);
    expect(c.calls.at(-1)).toEqual(["light", "turn_on", { entity_id: "light.pendants", brightness_pct: 84 }]);
  });
  it("opens more-info on hold", async () => {
    vi.useFakeTimers();
    const c = await mount("nsp-light-card", { entity: "light.pendants" }, [light("light.pendants")]);
    const seen: string[] = [];
    c.el.addEventListener("hass-more-info", (e: CustomEvent) => seen.push(e.detail.entityId));
    press(c.$(".tile"), "pointerdown"); vi.advanceTimersByTime(600); press(c.$(".tile"), "pointerup");
    expect(seen).toEqual(["light.pendants"]);
    expect(c.calls).toHaveLength(0);
  });
  it("shows a room with a count and All off", async () => {
    const c = await mount("nsp-light-card", { name: "Kitchen", lights: [{ entity: "light.a", fitting: "spot" }, "light.b", "light.c"] },
      [light("light.a"), light("light.b", "off"), light("light.c")]);
    expect(c.all(".tile")).toHaveLength(3);
    expect(c.$(".head .nm").textContent).toContain("2 on");
    c.$(".off").click();
    expect(c.calls.at(-1)).toEqual(["light", "turn_off", { entity_id: ["light.a", "light.c"] }]);
    await c.update([light("light.a", "off"), light("light.b", "off"), light("light.c", "off")]);
    expect(c.$(".off")).toBeNull();
    expect(c.$(".head .nm").textContent).toContain("All off");
  });
  it("greys out an unavailable light and ignores taps", async () => {
    const c = await mount("nsp-light-card", { entity: "light.gone" }, []);
    expect(c.$(".tile").className).toContain("na");
    press(c.$(".tile"), "pointerdown"); press(c.$(".tile"), "pointerup");
    expect(c.calls).toHaveLength(0);
  });
});

describe("NSP thermostat ticks", () => {
  const clim = (a: object = {}, state = "heat") => ent("climate.t", state, { hvac_modes: ["heat", "off"], hvac_action: "heating", current_temperature: 19.5, temperature: 21, min_temp: 10, max_temp: 30, target_temp_step: 0.5, ...a });
  const scale = (s: ReturnType<typeof ent>) => thermoTicks(buildThermostat(hassOf([s]), { type: "x", entity: "climate.t" }));
  const cls = (s: ReturnType<typeof ent>, c: string) => scale(s).ticks.filter((t) => t.cls === c).map((t) => t.v);

  it("draws one tick to each half degree, lit from the room to the target while heating", () => {
    expect(scale(clim()).ticks).toHaveLength(41);
    expect(cls(clim(), "cur")).toEqual([19.5]);
    expect(cls(clim(), "lit")).toEqual([20, 20.5]);
    expect(cls(clim(), "tgt")).toEqual([21]);
    expect(cls(clim({ hvac_action: "idle" }), "lit")).toEqual([]);
    expect(cls(clim({}, "off"), "tgt")).toEqual([]);
  });
  it("moves one tick for a half degree thermostat and two for a whole degree one", async () => {
    for (const [step, ticks] of [[0.5, 1], [1, 2]]) {
      const c = await mount("nsp-thermostat-card", { entity: "climate.t", ticks: true }, [clim({ target_temp_step: step })]);
      const at = () => c.all(".scale i").findIndex((i: Element) => i.classList.contains("tgt")), before = at();
      c.all(".step")[1].click(); await c.el.updateComplete;
      expect(at() - before).toBe(ticks);
    }
    expect((await mount("nsp-thermostat-card", { entity: "climate.t" }, [clim()])).$(".scale")).toBeNull();
  });
  it("slides by whole steps and sends once, and ignores a touch that doesn't slide", async () => {
    vi.useFakeTimers();
    const c = await mount("nsp-thermostat-card", { entity: "climate.t", ticks: true }, [clim({ target_temp_step: 1 })]);
    const el = c.$(".scale"); el.getBoundingClientRect = () => ({ width: 400 }) as DOMRect; // 40 gaps: 10 px to a tick
    const go = (type: string, x: number) => el.dispatchEvent(new PointerEvent(type, { button: 0, clientX: x, clientY: 5, bubbles: true }));
    go("pointerdown", 100); go("pointerup", 103); vi.advanceTimersByTime(1000);
    expect(c.calls).toHaveLength(0);
    go("pointerdown", 100); go("pointermove", 112); go("pointermove", 141); vi.advanceTimersByTime(1000);
    expect(c.calls).toHaveLength(0);
    go("pointerup", 141); vi.advanceTimersByTime(1000);
    expect(c.calls).toEqual([["climate", "set_temperature", { entity_id: "climate.t", temperature: 23 }]]);
    vi.useRealTimers();
  });
});

describe("NSP section header", () => {
  const list = [ent("sensor.out", "7.5", { unit_of_measurement: "°C" }), ent("lock.door", "unlocked"), ent("binary_sensor.pir", "on", { device_class: "occupancy" }), ent("sensor.extra", "1")];
  it("works with only a name, and under its old name", async () => {
    for (const tag of ["nsp-section-header-card", "nsp-area-card"]) {
      const c = await mount(tag, { name: "Garden" }, []);
      expect(c.$(".area .nm").textContent).toBe("Garden");
      expect(c.$(".part")).toBeNull();
    }
    expect(window.customCards!.some((c) => c.type === "nsp-section-header-card")).toBe(true);
    expect(window.customCards!.some((c) => c.type === "nsp-area-card")).toBe(false);
  });
  it("shows any entity with its own icon, three at most", async () => {
    const c = await mount("nsp-section-header-card", { items: [{ entity: "sensor.out", icon: "mdi:thermometer" }, { entity: "lock.door", colour: "#0000ff" }, "binary_sensor.pir", "sensor.extra"] }, list);
    const [a, b, m, ...rest] = c.all(".part");
    expect(rest).toHaveLength(0);
    expect(a.textContent).toContain("7.5°C");
    expect((a.querySelector("ha-icon") as any).icon).toBe("mdi:thermometer");
    expect(b.className).toContain("now");
    expect(b.getAttribute("style")).toContain("color");
    expect(m.textContent).toContain("Now");
    expect(m.querySelector(".wave")).toBeTruthy();
  });
});

describe("NSP area header", () => {
  const motion = (state: string, minsAgo = 0) => ({ ...ent("binary_sensor.hall_motion", state, { device_class: "motion" }), last_changed: new Date(Date.now() - minsAgo * 60_000).toISOString() });
  const hdr = { name: "Hallway", motion: "binary_sensor.hall_motion", battery: "sensor.hall_battery", override: "switch.hall_hold" };
  const states = (m = motion("off", 2), held = "on", bat = "82") => [m, ent("sensor.hall_battery", bat, { unit_of_measurement: "%" }), ent("switch.hall_hold", held), ent("light.a", "on", { supported_color_modes: ["brightness"], brightness: 255 })];
  const press = (el: HTMLElement, type: string) => el.dispatchEvent(new PointerEvent(type, { button: 0, clientX: 5, clientY: 5, bubbles: true }));

  it("says how long since motion", () => {
    expect(motionText(motion("on"))).toEqual({ text: "Now", now: true });
    expect(motionText(motion("off", 0.2)).text).toBe("<1 min");
    expect(motionText(motion("off", 12)).text).toBe("12 min");
    expect(motionText(motion("off", 185)).text).toBe("3 h");
    expect(motionText(motion("off", 3000)).text).toBe("2 d");
    expect(motionText(undefined).text).toBe("–");
  });
  it("reads a battery percentage or a low-battery sensor", () => {
    expect(batteryText(ent("sensor.b", "82.4"))).toEqual({ text: "82%", pct: 82, low: false });
    expect(batteryText(ent("sensor.b", "12")).low).toBe(true);
    expect(batteryText(ent("binary_sensor.b", "on"))).toMatchObject({ text: "Low", low: true });
  });
  it("defaults each part's tap and hold", () => {
    expect(partAction({}, "override", "tap").action).toBe("toggle");
    expect(partAction({}, "override", "hold").action).toBe("more-info");
    expect(partAction({}, "motion", "tap").action).toBe("more-info");
    expect(partAction({}, "battery", "hold").action).toBe("none");
    expect(partAction({ motion_hold_action: { action: "navigate", navigation_path: "/x" } }, "motion", "hold").action).toBe("navigate");
  });
  it("shows the header over a room, and the pin toggles the override", async () => {
    const c = await mount("nsp-light-card", { ...hdr, lights: ["light.a"] }, states());
    expect(c.$(".area .nm").textContent).toBe("Hallway");
    const [m, b] = c.all(".part");
    expect(m.textContent).toContain("2 min");
    expect(b.textContent).toContain("82%");
    expect(c.$(".pin").className).toContain("held");
    press(c.$(".pin"), "pointerdown"); press(c.$(".pin"), "pointerup");
    expect(c.calls.at(-1)).toEqual(["homeassistant", "toggle", { entity_id: "switch.hall_hold" }]);
  });
  it("runs the configured tap and hold on motion and battery", async () => {
    vi.useFakeTimers();
    const c = await mount("nsp-area-card", { ...hdr, battery_hold_action: { action: "perform-action", perform_action: "script.check", data: {} } }, states(motion("on"), "off", "12"));
    const seen: string[] = [];
    c.el.addEventListener("hass-more-info", (e: CustomEvent) => seen.push(e.detail.entityId));
    const [m, b] = c.all(".part");
    expect(m.className).toContain("now");
    expect(b.className).toContain("low");
    expect(c.$(".pin").className).not.toContain("held");
    press(m, "pointerdown"); press(m, "pointerup");
    expect(seen).toEqual(["binary_sensor.hall_motion"]);
    press(b, "pointerdown"); vi.advanceTimersByTime(600); press(b, "pointerup");
    expect(c.calls.at(-1)).toEqual(["script", "check", {}, undefined]);
    expect(c.$(".grid")).toBeNull();
  });
  it("switches the room off when the name is held", async () => {
    vi.useFakeTimers();
    const c = await mount("nsp-light-card", { ...hdr, lights: ["light.a"] }, states());
    press(c.$(".area .nm"), "pointerdown"); vi.advanceTimersByTime(600); press(c.$(".area .nm"), "pointerup");
    expect(c.calls.at(-1)).toEqual(["light", "turn_off", { entity_id: ["light.a"] }]);
  });
  it("follows a light's own tap_action", async () => {
    const c = await mount("nsp-light-card", { entity: "light.a", tap_action: { action: "more-info" } }, states());
    const seen: string[] = [];
    c.el.addEventListener("hass-more-info", (e: CustomEvent) => seen.push(e.detail.entityId));
    press(c.$(".tile"), "pointerdown"); press(c.$(".tile"), "pointerup");
    expect(seen).toEqual(["light.a"]);
    expect(c.calls).toHaveLength(0);
  });
});

describe("NSP editors", () => {
  it("turns one light into a room and adds a row", async () => {
    const c = await mount("nsp-light-card-editor", { entity: "light.a", fitting: "pendant" }, []);
    let cfg: any;
    c.el.addEventListener("config-changed", (e: CustomEvent) => { cfg = e.detail.config; });
    c.$(".mode").click(); await c.el.updateComplete;
    expect(cfg).toEqual({ type: "custom:nsp-light-card-editor", lights: [{ entity: "light.a", fitting: "pendant" }] });
    c.$(".add").click(); await c.el.updateComplete;
    expect(c.all(".row")).toHaveLength(2);
  });
  it("adds an empty light preset row", async () => {
    const c = await mount("nsp-light-presets-card-editor", { scenes: ["scene.a"] }, []);
    c.$(".add").click(); await c.el.updateComplete;
    expect(c.all(".row")).toHaveLength(2);
  });
});

describe("NSP plates", () => {
  const cam = "event.driveway_vehicle";
  const fire = (plate: string | undefined, at: string, id: string) => ent(cam, at, { friendly_name: "Driveway Vehicle", event_type: "vehicle_detected", event_id: id, license_plate: plate, confidence: 90 });
  const cfg = { type: "x", entity: cam, plates: { "ab12 cde": "Sam’s car", "CD34EFG": "Mum" } };
  it("reads plates, matches names whatever the spacing, and keeps one row per event", () => {
    const h = (p: string, t: number, id: string) => plateHit(cam, { state: new Date(t).toISOString(), attributes: { license_plate: p, event_id: id } })!;
    expect(plateHit(cam, { state: "2026-12-24T10:00:00Z", attributes: { event_type: "vehicle_detected" } })).toBeUndefined();
    const rows = plateRows([h("AB12CDE", 1000, "a"), h("yk19wxz", 3000, "b"), h("YK19WXZ", 3000, "b"), h("CD34 EFG", 2000, "c"), h("ZZ1", 4000, "d")], cfg);
    expect(rows.map((r) => [r.plate, r.name, r.known])).toEqual([["ZZ1", undefined, false], ["YK19 WXZ", undefined, false], ["CD34EFG", "Mum", true], ["AB12 CDE", "Sam’s car", true]]);
    expect(plateRows([h("AB12CDE", 1, "a"), h("CD34EFG", 2, "b")], { ...cfg, count: 1 })).toHaveLength(1);
    expect(plateRows([], { type: "x", plates: [{ plate: "AB12CDE", name: "Van" }] })).toEqual([]);
  });
  it("picks Home Assistant's icon and the car's colour, and describes unnamed cars", () => {
    expect(vehicleLook("red", "suv")).toEqual({ icon: "mdi:car-estate", tint: "#ff5a52", desc: "Red SUV" });
    expect(vehicleLook("white", "hatchback")).toMatchObject({ icon: "mdi:car-hatchback", desc: "White hatchback" });
    expect(vehicleLook("black", "pickuptruck")).toMatchObject({ icon: "mdi:car-pickup", tint: "#5c5c60", desc: "Black pickup" });
    expect(vehicleLook(undefined, "motorcycle")).toMatchObject({ icon: "mdi:motorbike", tint: "#8f8f91", desc: "Motorbike" });
    expect(vehicleLook("blue", undefined)).toMatchObject({ icon: "mdi:car-side", desc: "Blue car" });
    expect(vehicleLook(undefined, undefined)).toEqual({ icon: "mdi:car-side", tint: "#8f8f91", desc: undefined });
    expect(vehicleLook("red", "suv", { SUV: "/local/x5.svg" }).icon).toBe("/local/x5.svg");
    const h = plateHit("event.x", { state: "2026-12-24T10:00:00Z", attributes: { license_plate: "AB12CDE", event_id: "e", attributes: { color: { val: "Grey", confidence: 80 }, vehicleType: { val: "pickupTruck", confidence: 70 } } } })!;
    expect([h.colour, h.vtype]).toEqual(["grey", "pickuptruck"]);
  });
  it("says how long ago", () => {
    const now = new Date(2026, 11, 24, 15, 0).getTime();
    expect(plateAgo(now - 20_000, now)).toBe("Now");
    expect(plateAgo(now - 12 * 60_000, now)).toBe("12 min");
    expect(plateAgo(now - 3 * 3600_000, now)).toBe("3 h");
    expect(plateAgo(new Date(2026, 11, 23, 22, 0).getTime(), now)).toBe("Yesterday");
  });
  it("lists the history newest first, yellow for known plates, and lights up a new car once", async () => {
    const el = document.createElement("nsp-plates-card") as any;
    const t = (m: number) => new Date(Date.now() - m * 60_000).toISOString();
    const hist = { [cam]: [
      { s: t(300), a: { license_plate: "AB12CDE", event_id: "e1" }, lu: Date.now() / 1000 - 18000 },
      { s: t(40), a: { license_plate: "YK19WXZ", event_id: "e2" }, lu: Date.now() / 1000 - 2400 },
    ] };
    let asked: any;
    const hass = (l: ReturnType<typeof ent>[]) => ({ ...hassOf(l), callWS: async (m: unknown) => { asked = m; return hist; } });
    el.setConfig({ ...cfg, type: "custom:nsp-plates-card" });
    el.hass = hass([fire("YK19WXZ", t(40), "e2")]);
    document.body.append(el);
    await el.updateComplete; await new Promise((r) => setTimeout(r)); await el.updateComplete;
    expect(asked).toMatchObject({ type: "history/history_during_period", entity_ids: [cam], no_attributes: false });
    const rows = () => [...el.shadowRoot.querySelectorAll(".r")] as HTMLElement[];
    expect(el.shadowRoot.querySelector(".hd .n").textContent).toBe("Driveway");
    expect(rows().map((r) => r.querySelector(".p")!.textContent + "|" + r.querySelector(".nm")!.textContent + "|" + r.querySelector(".t")!.textContent))
      .toEqual(["YK19 WXZ|Unknown|40 min", "AB12 CDE|Sam’s car|5 h"]);
    expect(rows()[1].className).toContain("k");
    expect(el.shadowRoot.querySelector(".new")).toBeNull();
    el.hass = hass([fire("CD34EFG", t(0), "e3")]);
    await el.updateComplete;
    expect(rows()[0].className).toMatch(/k.*new/);
    expect(rows()[0].querySelector(".nm")!.textContent).toBe("Mum");
    expect((rows()[0].querySelector("ha-icon") as any).icon).toBe("mdi:car-side");
    expect((rows()[0].querySelector(".vi") as HTMLElement).style.color).not.toBe("");
    expect(rows()).toHaveLength(3);
  });
  it("needs an entity", () => {
    expect(() => (document.createElement("nsp-plates-card") as any).setConfig({ type: "x" })).toThrow();
  });
});

describe("Halo update", () => {
  const up = (state: string, a: object, id = "update.halo_cards_update") => ent(id, state, { title: "Halo Cards", ...a });
  const view = (l: ReturnType<typeof ent>[], cfg = {}) => updateView(hassOf(l), { type: "x", ...cfg }, "0.39.0");
  it("finds the HACS entity and works out the state", () => {
    expect(view([]).kind).toBe("missing");
    expect(view([up("off", { installed_version: "0.39.0", latest_version: "0.39.0" }, "update.hacs_thing")]).entity).toBe("update.hacs_thing");
    expect(view([up("off", { installed_version: "v0.39.0", latest_version: "v0.39.0" })])).toMatchObject({ kind: "current", status: "0.39.0 · up to date", button: "Check" });
    expect(view([up("on", { installed_version: "0.39.0", latest_version: "0.40.0" })])).toMatchObject({ kind: "update", status: "0.40.0 is out · you have 0.39.0", button: "Update" });
    expect(view([up("on", { installed_version: "0.39.0", latest_version: "0.40.0", in_progress: 40 })])).toMatchObject({ kind: "installing", progress: 40 });
    expect(view([up("on", { installed_version: "0.39.0", latest_version: "0.40.0", in_progress: true })]).progress).toBeUndefined();
    expect(view([up("off", { installed_version: "0.40.0", latest_version: "0.40.0" })])).toMatchObject({ kind: "reload", status: "0.40.0 installed · this screen runs 0.39.0", button: "Reload" });
    expect(view([up("off", { installed_version: "0.39.0" }), up("off", { installed_version: "1" }, "update.other")], { entity: "update.other" }).entity).toBe("update.other");
  });
  it("works for any update entity, without comparing it to this screen's version", () => {
    const edf = up("off", { title: "EDF", installed_version: "1.5.0", latest_version: "1.5.0" }, "update.edf_update");
    expect(updateView(hassOf([edf]), { type: "x", entity: "update.edf_update" }, "0.39.0")).toMatchObject({ name: "EDF", kind: "current", status: "1.5.0 · up to date" });
  });
  it("refreshes a Marketplace repository on Check", async () => {
    const el = document.createElement("halo-update-card") as any, ws: any[] = [], calls: unknown[][] = [];
    const edf = up("off", { title: null, friendly_name: "EDF", installed_version: "0.3.0", latest_version: "0.3.0" }, "update.edf");
    el.setConfig({ type: "custom:halo-update-card", entity: "update.edf" });
    el.hass = { ...hassOf([edf]), callService: async (...a: unknown[]) => { calls.push(a); }, callWS: async (m: any) => {
      ws.push(m);
      if (m.type === "config/entity_registry/get") return { platform: "marketplace", unique_id: "514928133" };
      if (m.type === "repairs/list_issues") return { issues: [] };
      return null;
    } };
    document.body.append(el);
    await el.updateComplete; await new Promise((r) => setTimeout(r));
    el.shadowRoot.querySelector(".go").click();
    await new Promise((r) => setTimeout(r)); await el.updateComplete;
    expect(ws).toContainEqual({ type: "marketplace/repository/refresh", repository: "514928133" });
    expect(calls).toEqual([]);
  });
  it("says why a check failed", async () => {
    const el = document.createElement("halo-update-card") as any;
    el.setConfig({ type: "custom:halo-update-card", entity: "update.edf" });
    el.hass = { ...hassOf([up("off", { title: null, friendly_name: "EDF", installed_version: "0.3.0", latest_version: "0.3.0" }, "update.edf")]), callService: async () => {},
      callWS: async (m: any) => { if (m.type === "config/entity_registry/get") return { platform: "marketplace", unique_id: "1" };
        if (m.type === "marketplace/repository/refresh") throw { code: "unauthorized", message: "Unauthorized" }; return { issues: [] }; } };
    document.body.append(el);
    await el.updateComplete;
    el.shadowRoot.querySelector(".go").click();
    await new Promise((r) => setTimeout(r)); await new Promise((r) => setTimeout(r)); await el.updateComplete;
    expect(el.shadowRoot.querySelector(".st").textContent).toBe("Couldn't check: only an admin can check");
  });
  it("checks, installs and shows this bundle's own version", async () => {
    const c = await mount("halo-update-card", {}, [up("off", { installed_version: VERSION, latest_version: VERSION })]);
    expect(c.$(".st").textContent).toBe(`${VERSION} · up to date`);
    c.$(".go").click();
    await new Promise((r) => setTimeout(r)); await c.el.updateComplete;
    expect(c.calls[0]).toEqual(["homeassistant", "update_entity", { entity_id: "update.halo_cards_update" }]);
    expect(c.$(".st").textContent).toBe("Checking…");
    await c.update([up("on", { installed_version: VERSION, latest_version: "99.0.0" })]);
    expect(c.$(".go").textContent).toBe("Update");
    c.$(".go").click();
    expect(c.calls[1]).toEqual(["update", "install", { entity_id: "update.halo_cards_update" }]);
    await c.update([up("on", { installed_version: VERSION, latest_version: "99.0.0", in_progress: true })]);
    expect(c.$(".go")).toBeNull();
    expect(c.$(".bar")).not.toBeNull();
  });
});

describe("NSP entity", () => {
  const list = () => [ent("sensor.co2", "900", { friendly_name: "Office CO₂", unit_of_measurement: "ppm" }), ent("sensor.t", "21.4", { friendly_name: "Temp", unit_of_measurement: "°C" }),
    ent("sensor.h", "48", { friendly_name: "Humidity", unit_of_measurement: "%" })];
  it("reads the value, colour rules, bar and secondary readings", () => {
    const v = nspEntityView(hassOf(list()), { type: "x", entity: "sensor.co2", bar: "dot", min: 400, max: 1400, target: 1000, colour: "teal",
      colour_rules: [{ above: 800, colour: "#ff0000" }], secondary: ["sensor.t", { entity: "sensor.h", name: "RH" }] });
    expect(v).toMatchObject({ layout: "row", name: "Office CO₂", value: "900", unit: "ppm", colour: "#ff0000" });
    expect(v.bar).toEqual({ style: "dot", frac: 0.5, target: 0.6, markers: [], zones: [] });
    expect(v.secondary).toEqual([{ name: "Temp", value: "21.4", unit: "°C" }, { name: "RH", value: "48", unit: "%" }]);
    expect(v.graph).toBeUndefined();
  });
  it("keeps the bar, graph and extras optional, and one secondary reading on a half tile", () => {
    const h = hassOf(list());
    const plain = nspEntityView(h, { type: "x", entity: "sensor.co2" });
    expect(plain.bar).toBeUndefined();
    expect(nspEntityView(h, { type: "x", entity: "sensor.co2", bar: true }).bar?.style).toBe("line");
    expect(nspEntityView(h, { type: "x", entity: "sensor.co2", graph: true }).graph).toBeUndefined(); // no graph on a row
    expect(nspEntityView(h, { type: "x", entity: "sensor.co2", layout: "tile", graph: true }).graph?.hours).toBe(24);
    expect(nspEntityView(h, { type: "x", entity: "sensor.co2", layout: "half", secondary: ["sensor.t", "sensor.h"] }).secondary).toHaveLength(1);
  });
  it("puts markers on the bar, from entities or fixed values, with zones below and above", async () => {
    const l = [ent("sensor.bat", "64", { unit_of_measurement: "%" }), ent("number.min", "10"), ent("number.max", "90"), ent("number.res", "30")];
    const cfg = { type: "x", entity: "sensor.bat", bar: "segments" as const, markers: [{ entity: "number.min", zone: "below" as const }, { entity: "number.res", colour: "#0000ff" },
      { entity: "number.max", zone: "above" as const }, { value: 50 }, { entity: "number.missing" }] };
    const b = nspEntityView(hassOf(l), cfg).bar!;
    expect(b.markers.map((m) => [m.frac, m.colour])).toEqual([[0.1, "#b9b9bb"], [0.3, "#0000ff"], [0.9, "#b9b9bb"], [0.5, "#b9b9bb"]]);
    expect(b.zones).toEqual([{ from: 0, to: 0.1 }, { from: 0.9, to: 1 }]);
    const c = await mount("nsp-entity-card", cfg, l);
    expect(c.el.shadowRoot.querySelectorAll(".mk").length).toBe(4);
    const zs = [...c.el.shadowRoot.querySelectorAll(".segs .zn")] as HTMLElement[];
    expect(zs.map((z) => [z.style.left, z.style.width])).toEqual([["0.0%", "10.0%"], ["90.0%", "10.0%"]]);
    await c.update([ent("sensor.bat", "64", { unit_of_measurement: "%" }), ent("number.min", "20"), ent("number.max", "90"), ent("number.res", "30")]);
    expect((c.el.shadowRoot.querySelector(".mk") as HTMLElement).style.left).toBe("20.0%");
    // A zone that ends part way through a cell hatches only that part
    await c.update([ent("sensor.bat", "64", { unit_of_measurement: "%" }), ent("number.min", "4"), ent("number.max", "90"), ent("number.res", "30")]);
    expect((c.el.shadowRoot.querySelector(".segs .zn") as HTMLElement).style.width).toBe("4.0%");
  });
  it("draws a row as a half tile when the card is under 300 px wide", async () => {
    const c = await mount("nsp-entity-card", { entity: "sensor.co2", bar: true, min: 0, max: 1000 }, list());
    expect(c.$(".row")).toBeTruthy();
    (c.el as any)._narrow = true;
    await (c.el as any).updateComplete;
    expect(c.$(".row")).toBeFalsy();
    expect(c.$(".half .bar")).toBeTruthy();
  });

  it("draws a row with its bar and secondary readings", async () => {
    const c = await mount("nsp-entity-card", { entity: "sensor.co2", bar: "segments", min: 0, max: 1000, secondary: ["sensor.t"] }, list());
    expect(c.$(".fig").textContent).toContain("900");
    expect(c.el.shadowRoot.querySelectorAll(".segs i.on").length).toBe(9);
    expect(c.$(".sec").textContent).toContain("Temp");
    c.$("ha-card").dispatchEvent(new PointerEvent("pointerdown", { button: 0 }));
    c.$("ha-card").dispatchEvent(new PointerEvent("pointerup", { button: 0 }));
  });
});

describe("NSP weather station", () => {
  const list = (dir = "45") => [ent("sensor.dir", dir, { unit_of_measurement: "°" }), ent("sensor.spd", "7.9", { unit_of_measurement: "km/h" }), ent("sensor.gust", "20.0", { unit_of_measurement: "km/h" }),
    ent("sensor.rain", "1.4", { unit_of_measurement: "mm" }), ent("sensor.rate", "0.2", { unit_of_measurement: "mm/h" }), ent("sensor.t", "14.2", { unit_of_measurement: "°C" }),
    ent("sensor.h", "80", { unit_of_measurement: "%" }), ent("sensor.p", "1022", { unit_of_measurement: "hPa" }), ent("sensor.tr", "-1.2")];
  const cfg = { type: "x", wind_direction: "sensor.dir", wind_speed: "sensor.spd", wind_gust: "sensor.gust", rain_today: "sensor.rain", rain_rate: "sensor.rate",
    temperature: "sensor.t", humidity: "sensor.h", pressure: "sensor.p", pressure_trend: "sensor.tr" };
  const rows = (c: object = cfg, l = list()) => weatherRows(hassOf(l), { type: "x", ...c }).map((r) => [r.part, r.value, r.unit, r.detail]);
  it("gives a row to each reading that is set", () => {
    expect(rows()).toEqual([["temperature", "14.2", "°C", "Temperature"], ["humidity", "80", "%", "Humidity"], ["pressure", "1022", "hPa", "Falling"], ["wind", "7.9", "km/h", "NE"], ["gust", "20", "km/h", "Gust"], ["rain", "1.4", "mm", "0.2 mm/h"]]);
    expect(rows({ temperature: "sensor.t", temperature_high: "sensor.t", temperature_low: "sensor.t" })).toEqual([["temperature", "14.2", "°C", "14.2–14.2°"]]);
    expect(rows({ temperature: "sensor.t", temperature_low: "sensor.t" })[0][3]).toBe("Low 14.2°");
    expect(rows({ temperature: "sensor.gone" })).toEqual([["temperature", "–", "", "Temperature"]]);
  });
  it("takes a direction as degrees or text", () => {
    const wind = (dir: string) => weatherRows(hassOf(list(dir)), cfg).find((r) => r.part === "wind")!;
    expect(wind("45")).toMatchObject({ detail: "NE", rotate: 225 });
    expect(wind("sw")).toMatchObject({ detail: "SW", rotate: 45 });
    expect(wind("unavailable")).toMatchObject({ detail: "Wind", rotate: undefined });
    expect(compassPoint(350)).toBe("N");
  });
  it("says how the station is doing", () => {
    const now = Date.parse("2026-12-24T12:00:00Z"), ago = (min: number) => new Date(now - min * 60_000).toISOString();
    const st = (c: object, ...more: ReturnType<typeof ent>[]) => { const s = stationState(hassOf([...list(), ...more]), { ...cfg, ...c }, now); return [s.online, ...s.status.map((x) => `${x.label}: ${x.value}`)]; };
    expect(st({})).toEqual([true]);
    expect(st({ uptime: "sensor.u", wifi: "sensor.w" }, ent("sensor.u", "432", { unit_of_measurement: "h" }), ent("sensor.w", "-63"))).toEqual([true, "Uptime: 18 days", "Wi-Fi: -63 dBm"]);
    expect(st({ uptime: "sensor.u" }, ent("sensor.u", "7200", { unit_of_measurement: "s" }))[1]).toBe("Uptime: 2 h");
    expect(st({ uptime: "sensor.u" }, ent("sensor.u", ago(180)))[1]).toBe("Uptime: 3 h");
    expect(st({ last_reading: "sensor.l" }, ent("sensor.l", ago(1)))[1]).toBe("Last reading: Just now");
    expect(st({ last_reading: "sensor.l" }, ent("sensor.l", ago(6)))[1]).toBe("Last reading: 6 min ago");
    expect(st({ version: "sensor.v" }, ent("sensor.v", "1.4.0"))).toEqual([true, "Version: 1.4.0"]);
    expect(st({ version: "sensor.v", wifi: "sensor.v", uptime: "sensor.v" }, ent("sensor.v", "unknown"))).toEqual([true]);
    const off = hassOf([ent("sensor.t", "unavailable"), ent("sensor.l", ago(40))]);
    expect(stationState(off, { type: "x", temperature: "sensor.t", last_reading: "sensor.l" }, now)).toEqual({ online: false, status: [{ label: "Last reading", value: "40 min ago", bad: true }] });
    expect(stationState(off, { type: "x", temperature: "sensor.t" }, now)).toEqual({ online: false, status: [] });
  });
  it("finds a HomeLab station's other readings, without overriding yours", () => {
    const of = (device_id: string, translation_key: string, platform = "homelab") => ({ device_id, translation_key, platform });
    const h = { ...hassOf(list()), entities: { "sensor.t": of("a", "temperature"), "sensor.hi": of("a", "high_today"), "sensor.lo": of("a", "low_today"), "sensor.l": of("a", "last_reading"), "sensor.w": of("a", "wifi_signal"), "sensor.u": of("a", "uptime"), "sensor.v": of("a", "version"), "sensor.other": of("b", "low_today") } } as any;
    expect(withStation(h, { type: "x", temperature: "sensor.t", temperature_low: "sensor.mine" })).toEqual({ type: "x", temperature: "sensor.t", temperature_high: "sensor.hi", temperature_low: "sensor.mine", last_reading: "sensor.l", wifi: "sensor.w", uptime: "sensor.u", version: "sensor.v" });
    expect(withStation(h, { type: "x", temperature: "sensor.h" })).toEqual({ type: "x", temperature: "sensor.h" });
  });
  it("draws an icon and a figure for each, opening its sensor", async () => {
    const c = await mount("nsp-weather-card", { ...cfg, wifi: "sensor.w" }, [...list(), ent("sensor.w", "-80")]);
    const cells = [...c.el.shadowRoot.querySelectorAll(".r")] as HTMLElement[];
    expect(cells.map((r) => r.querySelector(".v")!.textContent)).toEqual(["14.2°", "80%", "1022hPa", "7.9km/h", "20km/h", "1.4mm"]);
    expect((c.$(".ttl nsp-status") as any).rows).toEqual([{ label: "Wi-Fi", value: "-80 dBm" }]);
    let opened = "";
    c.el.addEventListener("hass-more-info", (e: Event) => { opened = (e as CustomEvent).detail.entityId; });
    cells[5].click();
    expect(opened).toBe("sensor.rain");
  });
});
