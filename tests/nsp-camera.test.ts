import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "../src/index";
import { autoTriggers, camerasOf, chipsOf, firedInHistory, kindOf, stillUrl, triggerKey, type Fired } from "../src/cards/nsp/camera-logic";
import { ent, hassOf } from "./helpers";

const NOW = new Date("2026-12-24T15:00:00Z").getTime();
const ago = (min: number) => new Date(NOW - min * 60_000).toISOString();
const at = (id: string, state: string, min: number, a = {}) => ({ ...ent(id, state, a), last_changed: ago(min), last_updated: ago(min) });
const cam = (id: string, state = "idle") => at(id, state, 60, { friendly_name: id === "camera.drive" ? "Driveway" : "Front door", entity_picture: `/api/camera_proxy/${id}?token=abc` });
const registry = (device: string, keys: Record<string, string | undefined>) => Object.fromEntries(Object.entries(keys).map(([id, translation_key]) => [id, { device_id: device, translation_key }]));

describe("NSP camera triggers", () => {
  it("knows the kinds, and doesn't take a doorbell's person for a ring or a car alarm for a car", () => {
    const k = (s: string) => kindOf(s)?.key;
    expect(["person_detected", "front_doorbell_person_detected", "vehicle", "drive_car", "car_alarm_detected", "pet", "package", "front_doorbell", "is_dark", "face"].map(k))
      .toEqual(["person", "person", "vehicle", "vehicle", undefined, "animal", "package", "doorbell", undefined, "person"]);
  });
  const ids = { "camera.drive": undefined, "binary_sensor.drive_motion": "motion", "binary_sensor.drive_person_detected": "person_detected", "binary_sensor.drive_vehicle_detected": "vehicle_detected",
    "binary_sensor.drive_tracking_person": "tracking_person", "binary_sensor.drive_detections_motion": "detections_motion", "event.drive_vehicle": "vehicle", "event.drive_doorbell": "doorbell", "switch.drive_person": "detections_person" };
  const hass = (over: object = ids) => ({ ...hassOf(Object.keys(over).map((id) => ent(id, "off"))), entities: { ...registry("d1", over as any), "binary_sensor.other_person": { device_id: "d2" } } }) as any;
  it("finds a camera's own sensors, one per kind, and the plate event only when plates are named", () => {
    expect(autoTriggers(hass(), "camera.drive").map((t) => t.entity)).toEqual(["binary_sensor.drive_person_detected", "binary_sensor.drive_vehicle_detected", "event.drive_doorbell"]);
    expect(autoTriggers(hass(), "camera.drive", true).map((t) => t.entity)).toContain("event.drive_vehicle");
    expect(autoTriggers(hass({ "camera.drive": undefined, "binary_sensor.drive_motion": "motion" }), "camera.drive")).toEqual([{ entity: "binary_sensor.drive_motion" }]);
    expect(autoTriggers(hass({ "camera.drive": undefined, "event.drive_smart": "smart_detection" }), "camera.drive")).toEqual([{ entity: "event.drive_smart" }]);
    expect(autoTriggers(hassOf([]), "camera.drive")).toEqual([]);
  });
  it("reads history: a restart or an attribute change isn't a new detection", () => {
    const t = NOW / 1000;
    expect(firedInHistory({ entity: "binary_sensor.p" }, [{ s: "off", lu: t - 900 }, { s: "on", lu: t - 600 }, { s: "on", lu: t - 590 }, { s: "off", lu: t - 500 }, { s: "unavailable", lu: t - 100 }, { s: "off", lu: t - 50 }]).map((f) => f.t)).toEqual([NOW - 600_000]);
    expect(firedInHistory({ entity: "lock.d", state: ["unlocked", "open"] }, [{ s: "locked", lu: t - 90 }, { s: "unlocked", lu: t - 60 }])).toHaveLength(1);
    const ev = [{ s: ago(9), a: { event_type: "person" } }, { s: ago(3), a: { event_type: "vehicle" } }];
    expect(firedInHistory({ entity: "event.d" }, ev)).toHaveLength(2);
    expect(firedInHistory({ entity: "event.d", state: "person" }, ev).map((f) => f.t)).toEqual([NOW - 9 * 60_000]);
  });
  it("shows each trigger once, latest first, with your names, plates and one chip per kind of an event", () => {
    const f = (t: number, x: Partial<Fired> = {}): Fired => ({ t: NOW - t * 60_000, active: false, ...x });
    const trig = [{ entity: "event.any" }, { entity: "event.drive_vehicle" }, { entity: "lock.front", state: "unlocked", name: "Unlocked", icon: "mdi:lock-open" }, { entity: "binary_sensor.p_person" }];
    const fired = new Map([[triggerKey(trig[0]), [f(30, { type: "person" }), f(20, { type: "animal" }), f(10, { type: "person" })]], [triggerKey(trig[1]), [f(5, { plate: "AB12CDE" })]], [triggerKey(trig[3]), [f(60, { active: true })]]]);
    const chips = chipsOf(hassOf([]), { type: "x", count: 9, plates: { "ab12 cde": "Sam’s car" } }, trig, fired, NOW);
    expect(chips.map((c) => `${c.name} ${c.ago}`)).toEqual(["Person Now", "Sam’s car 5 min", "Person 10 min", "Animal 20 min", "Unlocked –"]);
    expect(chips[4].icon).toBe("mdi:lock-open");
    expect(chipsOf(hassOf([]), { type: "x" }, trig, fired, NOW)).toHaveLength(4);
  });
  it("takes one camera or several, and sizes the still", () => {
    expect(camerasOf({ type: "x", entity: "camera.a", name: "A" })).toEqual([{ entity: "camera.a", name: "A", triggers: undefined }]);
    expect(camerasOf({ type: "x", cameras: ["camera.a", { entity: "" }] })).toEqual([{ entity: "camera.a" }]);
    expect(stillUrl(cam("camera.drive"), 5, { w: 456, h: 257 })).toBe("/api/camera_proxy/camera.drive?token=abc&width=456&height=257&_ts=5");
  });
});

describe("NSP camera card", () => {
  const imgs: any[] = [];
  beforeEach(() => {
    vi.useFakeTimers({ now: NOW });
    imgs.length = 0;
    vi.stubGlobal("Image", function () { const i = document.createElement("img"); Object.defineProperty(i, "naturalWidth", { value: 1600 }); Object.defineProperty(i, "naturalHeight", { value: 900 }); imgs.push(i); return i; });
  });
  afterEach(() => { document.body.innerHTML = ""; vi.unstubAllGlobals(); vi.useRealTimers(); });
  const P = "binary_sensor.front_person", V = "binary_sensor.drive_vehicle";
  const cfg = { cameras: [{ entity: "camera.drive", triggers: [V] }, { entity: "camera.front", triggers: [P] }] };
  const mount = async (c: object, list: any[], hist: object = {}) => {
    const el = document.createElement("nsp-camera-card") as any, asked: any[] = [];
    const set = async (l: any[]) => { el.hass = { ...hassOf(l), callWS: async (m: unknown) => { asked.push(m); return hist; } }; await el.updateComplete; };
    el.setConfig({ type: "custom:nsp-camera-card", ...c });
    document.body.append(el);
    await set(list); await vi.advanceTimersByTimeAsync(0); await el.updateComplete;
    const $ = (s: string) => el.shadowRoot.querySelector(s);
    return { el, set, asked, $, tab: () => $(".tab.on b").textContent, step: async (ms: number) => { await vi.advanceTimersByTimeAsync(ms); await el.updateComplete; } };
  };
  const tap = (e: Element) => { e.dispatchEvent(new PointerEvent("pointerdown", { button: 0 })); e.dispatchEvent(new PointerEvent("pointerup")); };
  const base = [cam("camera.drive"), cam("camera.front"), at(V, "off", 1), at(P, "off", 1)];

  it("shows when something last triggered from the history, not when its sensor last changed", async () => {
    const c = await mount({ entity: "camera.drive", triggers: [V] }, base, { [V]: [{ s: "on", lu: (NOW - 40 * 60_000) / 1000 }, { s: "off", lu: (NOW - 39 * 60_000) / 1000 }] });
    expect(c.asked[0]).toMatchObject({ entity_ids: [V], no_attributes: true });
    expect(c.$(".chip .n").textContent).toBe("Vehicle");
    expect(c.$(".chip .t").textContent).toBe("40 min");
  });
  it("turns to the camera that triggers, stays while it's still going, then goes back", async () => {
    const c = await mount(cfg, base);
    expect(c.tab()).toBe("Driveway");
    const on = [...base.slice(0, 3), at(P, "on", 0)];
    await c.set(on);
    expect(c.tab()).toBe("Front door");
    expect(c.$(".chip.now .t").textContent).toBe("Now");
    await c.step(90_000);
    expect(c.tab()).toBe("Front door");
    await c.set([...base.slice(0, 3), at(P, "off", -1.5)]);
    await c.step(10_000);
    expect(c.tab()).toBe("Driveway");
  });
  it("doesn't turn with auto_focus off, and your own choice of camera sticks", async () => {
    const c = await mount({ ...cfg, auto_focus: false }, base);
    await c.set([...base.slice(0, 3), at(P, "on", 0)]);
    expect(c.tab()).toBe("Driveway");
    c.el.shadowRoot.querySelectorAll(".tab")[1].click();
    await c.step(120_000);
    expect(c.tab()).toBe("Front door");
  });
  it("keeps the old still until the next has loaded, then asks for one the card's size", async () => {
    const c = await mount({ entity: "camera.drive", triggers: [] }, base);
    expect(c.$(".msg").textContent).toBe("Loading…");
    expect(c.$(".chips")).toBeNull();
    imgs[0].onload(); await c.el.updateComplete;
    expect(c.$(".pic img")).toBe(imgs[0]);
    await c.step(58_000);
    expect(imgs).toHaveLength(1);
    await c.step(2000);
    expect(imgs).toHaveLength(2);
    expect(imgs[1].src).toContain("width=456&height=257");
    expect(c.$(".pic img")).toBe(imgs[0]);
    imgs[1].onerror(); await c.el.updateComplete;
    expect(c.$(".pic img")).toBe(imgs[0]);
  });
  it("takes a new still when refresh is tapped, not live video, and waits a full minute again after it", async () => {
    const c = await mount({ entity: "camera.drive", triggers: [V] }, [...base.slice(0, 2), at(V, "on", 0)]);
    imgs[0].onload(); await c.el.updateComplete;
    await c.step(30_000);
    expect(imgs).toHaveLength(1);
    c.$(".again").click(); await c.el.updateComplete;
    expect(imgs).toHaveLength(2);
    expect(c.$(".again").disabled).toBe(true);
    expect(c.$(".live")).toBeNull();
    imgs[1].onload(); await c.el.updateComplete;
    expect(c.$(".again").disabled).toBe(false);
    await c.step(58_000);
    expect(imgs).toHaveLength(2);
    await c.step(3000);
    expect(imgs).toHaveLength(3);
  });
  it("goes live on a tap, stops by itself, and stops when taken off the page", async () => {
    if (!customElements.get("ha-camera-stream")) customElements.define("ha-camera-stream", class extends HTMLElement {});
    const c = await mount({ entity: "camera.drive", triggers: [], live_seconds: 30 }, base);
    tap(c.$(".pic")); await c.step(0);
    expect(c.$("ha-camera-stream").stateObj.entity_id).toBe("camera.drive");
    await c.step(31_000);
    expect(c.$("ha-camera-stream")).toBeNull();
    tap(c.$(".pic")); await c.step(0);
    expect(c.$("ha-camera-stream")).not.toBeNull();
    c.el.remove(); await c.step(0);
    expect(c.$("ha-camera-stream")).toBeNull();
    const n = imgs.length; await c.step(60_000);
    expect(imgs).toHaveLength(n);
  });
  it("says when a camera is offline or missing, and needs one", async () => {
    expect((await mount({ entity: "camera.drive" }, [cam("camera.drive", "unavailable")])).$(".msg").textContent).toBe("Driveway is offline");
    expect((await mount({ entity: "camera.gone" }, [])).$(".msg").textContent).toContain("wasn't found");
    expect(() => (document.createElement("nsp-camera-card") as any).setConfig({ type: "x" })).toThrow();
  });
});

describe("NSP camera editor", () => {
  it("adds a camera to a single-camera config without losing it", async () => {
    const ed = document.createElement("nsp-camera-card-editor") as any;
    ed.hass = hassOf([]); ed.setConfig({ type: "x", entity: "camera.a", layout: "tile" });
    document.body.append(ed); await ed.updateComplete;
    let out: any; ed.addEventListener("config-changed", (e: CustomEvent) => { out = e.detail.config; });
    ed.shadowRoot.querySelector("button.add").click(); await ed.updateComplete;
    expect(out).toEqual({ type: "x", layout: "tile", cameras: [{ entity: "camera.a", name: undefined }, { entity: "" }] });
    expect(ed.shadowRoot.querySelectorAll(".row")).toHaveLength(2);
    ed.remove();
  });
});
