import { afterEach, describe, expect, it } from "vitest";
import "../src/index";
import { DEFAULT_STATS, EXTRAS, flightsView, flightsWatched, type Extra, type NspFlightsConfig } from "../src/cards/nsp/flights-logic";
import { ent, hassOf } from "./helpers";

const NOW = Date.parse("2026-12-24T12:00:00Z"), cfg: NspFlightsConfig = { type: "x", entity: "sensor.adsb" };
const day = { receiver_now: NOW / 1000 - 10, with_position: 18, messages_per_second: 1412, range: 231500, range_best: 372000, seen_today: 1284, hours: [5, null, 9], furthest_today: { distance: 201, flight: "UAE7KT" },
  highest: { value: 43000, flight: "NJE4TB", type: "GLEX" }, military: 0, new_types: ["A", "B", "C", "D"], signal: -14.2, noise: -31, strong: 2.5, gain: 42.1, cpu: 14, dropped: 0, ppm: -1.3, since: NOW / 1000 - 12 * 86400 };
const hass = (attrs: object = {}, state = "23") => hassOf([ent("sensor.adsb", state, { ...day, ...attrs })]);
const stats = (show?: Extra[], attrs: object = {}, more: object = {}) => flightsView(hass(attrs), { ...cfg, ...more, show }, NOW).stats.map((x) => [x.label, x.value, x.unit]);

describe("NSP flights", () => {
  it("counts aircraft and says how long it has been up", () => {
    expect(flightsView(hass(), cfg, NOW)).toMatchObject({ heard: 23, seen: "1,284", ticks: [{ name: "Ultrafeeder", health: "up" }], status: [{ label: "Ultrafeeder", value: "Up 12 days", bad: false }], hours: [5, undefined, 9], stale: undefined, alerts: [], lines: [] });
  });
  it("shows the radio's figures until you choose others", () => {
    expect(stats()).toEqual([["Signal", "-14.2", "dB"], ["Noise", "-31.0", "dB"], ["Gain", "42.1", "dB"], ["Too strong", "2.5", "%"], ["Messages", "1,412", "/s"], ["Range now", "144", "mi"], ["Furthest", "231", "mi"], ["Processor", "14", "%"]]);
    expect(stats(["snr", "dropped", "ppm", "best", "military", "new_types", "highest", "nonsense" as never], {}, { distance: "km" }))
      .toEqual([["Signal over noise", "16.8", "dB"], ["Dropped samples", "0", "%"], ["Tuning error", "-1.3", "ppm"], ["Best range", "372", "km"], ["Military", "0", ""], ["New types today", "4", ""], ["Highest", "43,000", "ft"]]);
  });
  it("leaves out what the receiver doesn't publish", () => {
    const bare = Object.fromEntries(Object.keys(day).map((k) => [k, undefined]));
    expect(stats(Object.keys(EXTRAS) as Extra[], bare)).toEqual([]);
    expect(stats(DEFAULT_STATS, { gain: null, cpu: null })).toHaveLength(6);
  });
  it("ticks the FR24 feeder, and says why when it stops", () => {
    const fr = (fr24: object | null) => { const v = flightsView(hass({ fr24 }), cfg, NOW); return [v.ticks.map((x) => `${x.name} ${x.health}`), v.status.map((x) => x.value), v.alerts, v.lines]; };
    expect(fr(null)).toEqual([["Ultrafeeder up"], ["Up 12 days"], [], []]);
    expect(fr({ status: "connected", connected: true, aircraft: 23, since: 1 })).toEqual([["FR24 up", "Ultrafeeder up"], ["Connected", "Up 12 days"], [], []]);
    expect(fr({ status: "disconnected", connected: false })).toEqual([["FR24 down", "Ultrafeeder up"], ["Not connected", "Up 12 days"], [], []]);
    expect(fr({ status: "no answer", connected: false })[1]).toEqual(["Not answering", "Up 12 days"]);
    expect(flightsView(hass(), { ...cfg, receiver_name: "Loft" }, NOW).ticks[0].name).toBe("Loft");
  });
  it("adds an emergency, and nothing about other aircraft", () => {
    expect(flightsView(hass({ planes: [{ flight: "BAW1", squawk: "1000", emergency: "none" }, { flight: "", reg: "G-ABCD", squawk: "7700" }] }), cfg, NOW).alerts).toEqual(["G-ABCD: emergency"]);
  });
  it("says when the receiver has stopped", () => {
    expect(flightsView(hass({ receiver_now: NOW / 1000 - 840 }), cfg, NOW)).toMatchObject({ stale: "14 min", ticks: [{ health: "down" }], status: [{ value: "No data for 14 min", bad: true }] });
    expect(flightsView(hassOf([ent("sensor.adsb", "unavailable")]), cfg, NOW)).toMatchObject({ heard: undefined, stats: [], lines: [] });
  });
});

describe("NSP flights card", () => {
  afterEach(() => { document.body.innerHTML = ""; });
  const mount = async (h: any, c: object = {}) => { const el = document.createElement("nsp-flights-card") as any; el.setConfig({ ...cfg, ...c }); el.hass = h; document.body.append(el); await el.updateComplete; return el; };
  const live = { receiver_now: Date.now() / 1000 };
  it("lists Uptime Kuma's monitors with their uptime", async () => {
    const h = hass(live) as any;
    Object.assign(h.states, { "sensor.a": ent("sensor.a", "up"), "sensor.a30": ent("sensor.a30", "99.96"), "sensor.b": ent("sensor.b", "down") });
    const kuma = (device_id: string, translation_key: string) => ({ platform: "uptime_kuma", device_id, translation_key });
    h.entities = { "sensor.a": kuma("a", "status"), "sensor.a30": kuma("a", "uptime_30d"), "sensor.b": kuma("b", "status") };
    h.devices = { a: { name: "Feeder" }, b: { name: "Receiver" } };
    const el = await mount(h, { services: ["Feeder", "Receiver", "Other"] });
    expect([...el.shadowRoot.querySelectorAll(".ln .x")].map((x: any) => x.textContent)).toEqual(["99.9% in 30 days", "Down", "Not found"]);
    expect(el.shadowRoot.querySelectorAll(".ln .x.bad")).toHaveLength(1);
    expect(flightsWatched(h, { ...cfg, services: ["Feeder"] })).toEqual(["sensor.adsb", "sensor.a", "sensor.a30"]);
  });
  it("ignores the old options for a radar and a list", async () => {
    const el = await mount(hass({ ...live, planes: [{ flight: "BAW1", distance: 3 }] }), { count: 4, radar: true });
    expect(el.shadowRoot.textContent).not.toContain("BAW1");
    expect([...el.shadowRoot.querySelectorAll(".fig")].map((x: any) => x.textContent)).toEqual(["23", "1,284"]);
  });
  it("drops the figures once the receiver stops", async () => {
    const el = await mount(hassOf([ent("sensor.adsb", "unavailable")]));
    expect(el.shadowRoot.querySelector("nsp-status").rows).toEqual([{ label: "Ultrafeeder", value: "Not answering", bad: true }]);
    expect(el.shadowRoot.querySelector(".ex")).toBeNull();
  });
  it("draws a bar for each hour heard, unless turned off", async () => {
    const h = hass({ ...live, hours: [5, null, 0, 9] });
    expect((await mount(h)).shadowRoot.querySelectorAll(".day rect")).toHaveLength(2);
    expect((await mount(h, { graph: false })).shadowRoot.querySelector(".day")).toBeNull();
  });
  it("says where the sensor comes from when it is missing", async () => {
    expect((await mount(hassOf([]))).shadowRoot.textContent).toContain("wasn't found");
  });
});
