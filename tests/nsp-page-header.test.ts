import { afterEach, describe, expect, it, vi } from "vitest";
import "../src/index";
import { dateLine, fitting, statusViews } from "../src/cards/nsp/page-logic";
import { ent, hassOf } from "./helpers";

const hass = hassOf([ent("lock.front", "locked"), ent("lock.back", "unlocked"), ent("sensor.t", "15.5", { unit_of_measurement: "°C" }), ent("sensor.wash", "0.0", { unit_of_measurement: "min" }),
  ent("binary_sensor.door", "on", { device_class: "door" }), ent("sensor.b", "12", { device_class: "battery", unit_of_measurement: "%" }), ent("switch.x", "off")]);
const tones = (...statuses: any[]) => statusViews(hass, { type: "x", statuses }).map((v) => v.tone);
afterEach(() => { vi.useRealTimers(); document.body.innerHTML = ""; });

describe("NSP Page Header", () => {
  it("turns amber for what needs you, or as told", () => {
    expect(tones("lock.front", "lock.back", "sensor.t", "binary_sensor.door", "sensor.b", "sensor.gone")).toEqual(["good", "warn", "", "warn", "warn", ""]);
    expect(tones({ entity: "sensor.t", warn_below: 16 }, { entity: "sensor.t", warn_above: 16 }, { entity: "lock.front", warn_when: "locked" }, { entity: "lock.back", warn_when: "jammed" })).toEqual(["warn", "", "warn", ""]);
  });
  it("shows what fits, with what needs you first", () => {
    const f = (room: number, warn = -1) => fitting([70, 50, 60].map((width, i) => ({ width, first: i === warn })), room, 10);
    expect([f(200), f(199), f(130), f(129), f(69)]).toEqual(["111", "110", "110", "100", "000"]);
    expect([f(140, 2), f(60, 2), f(20, 2)]).toEqual(["101", "001", "001"]);
  });
  it("hides a status in the states given, however YAML reads them", () => {
    const n = (entity: string, hide_when: any) => tones({ entity, hide_when }).length;
    expect([n("sensor.wash", "0, unavailable"), n("sensor.wash", 0), n("switch.x", false), n("switch.x", "on"), n("sensor.gone", "unavailable"), n("sensor.t", [])]).toEqual([0, 0, 0, 1, 0, 1]);
  });
  it("shows title, date and readings, and opens an entity on a tap", async () => {
    vi.useFakeTimers({ now: new Date(2026, 11, 25, 19, 51), toFake: ["Date"] });
    expect(dateLine(Date.now())).toBe("19:51 · Friday 25 December");
    expect(dateLine(Date.now(), true)).toBe("19:51 · Fri 25 Dec");
    const el = document.createElement("nsp-page-header-card") as any; el.setConfig({ type: "x", name: "Energy", statuses: ["sensor.t", "lock.back"] }); el.hass = hass; document.body.append(el); await el.updateComplete;
    const q = (s: string) => el.shadowRoot.querySelector(s);
    expect([q(".t").textContent, q(".d").textContent, q("button").textContent.trim(), el.shadowRoot.querySelectorAll("button")[1].className.trim()]).toEqual(["Energy", "19:51 · Friday 25 December", "15.5°", "warn"]);
    expect(el.getGridOptions()).toMatchObject({ columns: "full", rows: "auto" });
    let opened = ""; el.addEventListener("hass-more-info", (e: any) => { opened = e.detail.entityId; });
    q("button").dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    expect(opened).toBe("sensor.t");
    const bare = document.createElement("nsp-page-header-card") as any; bare.setConfig({ type: "x" }); bare.hass = { ...hass, themes: { darkMode: false } }; document.body.append(bare); await bare.updateComplete;
    expect([bare.shadowRoot.querySelector(".ss"), bare.shadowRoot.querySelector("ha-card").classList.contains("light")]).toEqual([null, true]);
  });
});
