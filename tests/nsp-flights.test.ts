import { afterEach, describe, expect, it } from "vitest";
import "../src/index";
import { compass, flightsView, ringFor, type NspFlightsConfig } from "../src/cards/nsp/flights-logic";
import { ent, hassOf } from "./helpers";

const NOW = Date.parse("2026-12-24T12:00:00Z"), cfg: NspFlightsConfig = { type: "x", entity: "sensor.adsb" };
const plane = (o: object) => ({ hex: "4007aa", flight: "BAW27K", reg: "G-EUUA", type: "A320", alt: 7025, climb: 1800, distance: 3.4, bearing: 48, track: 95, emergency: "none", squawk: "1000", ...o });
const hass = (attrs: object = {}, state = "23") => hassOf([ent("sensor.adsb", state, { receiver_now: NOW / 1000 - 10, with_position: 18, messages_per_second: 412, range: 231500, range_best: 372000, planes: [plane({})], radar: [[10, 90, 45], [40, 180, -1]], ...attrs })]);

describe("NSP flights", () => {
  it("reads the receiver in the unit you choose", () => {
    const v = flightsView(hass(), cfg, NOW);
    expect(v).toMatchObject({ heard: 23, located: 18, range: "144 mi", ring: "50 mi", stale: undefined });
    expect(v.planes[0]).toMatchObject({ name: "BAW27K", type: "A320", alt: "7,000 ft", dir: "up", where: "3.9 mi NE", alert: "" });
    expect(flightsView(hass(), { ...cfg, distance: "km" }, NOW).range).toBe("232 km");
  });
  it("puts north up on the radar", () => {
    const [east, south] = flightsView(hass(), { ...cfg, distance: "nm" }, NOW).blips;
    expect(east.x).toBeCloseTo(0.2); expect(east.y).toBeCloseTo(0); expect(east.turn).toBe(45);
    expect(south.y).toBeCloseTo(0.8); expect(south.turn).toBeUndefined();
    expect([compass(359), compass(-90), ringFor(0), ringFor(151)]).toEqual(["N", "W", 5, 200]);
  });
  it("puts emergencies first, and copes with gaps in the data", () => {
    const v = flightsView(hass({ planes: [plane({ flight: "", alt: "ground", climb: null }), plane({ flight: "", reg: "", alt: null, distance: 30 }), plane({ flight: "RYR1", squawk: "7700" })] }), cfg, NOW);
    expect(v.planes.map((p) => [p.name, p.alt, p.alert])).toEqual([["RYR1", "7,000 ft", "Emergency"], ["G-EUUA", "On the ground", ""], ["4007AA", "", ""]]);
  });
  it("says when the receiver has stopped", () => {
    expect(flightsView(hass({ receiver_now: NOW / 1000 - 840 }), cfg, NOW).stale).toBe("14 min");
    expect(flightsView(hassOf([ent("sensor.adsb", "unavailable")]), cfg, NOW)).toMatchObject({ heard: undefined, planes: [], blips: [] });
  });
});

describe("NSP flights, the day's figures", () => {
  const day = { seen_today: 1284, hours: [5, null, 9], furthest_today: { distance: 201, flight: "UAE7KT" }, highest: { value: 43000, flight: "NJE4TB", type: "GLEX" }, military: 0, new_types: ["A", "B", "C", "D", "E"], signal: -14.2, noise: -31, since: NOW / 1000 - 7200 };
  it("gives today's figures and the ones asked for, in order", () => {
    const v = flightsView(hass(day), { ...cfg, show: ["signal", "highest", "military", "new_types", "fastest", "messages", "best", "since", "nonsense" as never] }, NOW);
    expect(v).toMatchObject({ seen: "1,284", far: { text: "231 mi", who: "UAE7KT" }, hours: [5, undefined, 9] });
    expect(v.extras.map((x) => [x.label, x.value, x.who])).toEqual([["Signal and noise", "-14 / -31 dB", ""], ["Highest", "43,000 ft", "NJE4TB GLEX"], ["Military", "0", ""], ["New types today", "A, B, C, D +1", ""],
      ["Messages", "412/s", ""], ["Best range since restart", "231 mi", ""], ["Running for", expect.stringContaining("2 h"), ""]]);
  });
  it("copes without them", () => {
    expect(flightsView(hass(), { ...cfg, show: ["highest", "busiest", "new_types", "record"] }, NOW)).toMatchObject({ seen: undefined, far: undefined, hours: [], extras: [] });
  });
});

describe("NSP flights card", () => {
  afterEach(() => { document.body.innerHTML = ""; });
  const mount = async (h: any, c: object = {}) => { const el = document.createElement("nsp-flights-card") as any; el.setConfig({ ...cfg, ...c }); el.hass = h; document.body.append(el); await el.updateComplete; return el; };
  it("shows aircraft, and a monitor's tick", async () => {
    const h = hass({ receiver_now: Date.now() / 1000 }) as any;
    h.states["sensor.rx_status"] = ent("sensor.rx_status", "down");
    h.entities = { "sensor.rx_status": { platform: "uptime_kuma", device_id: "d", translation_key: "status" } };
    h.devices = { d: { name: "Receiver" } };
    const el = await mount(h, { services: ["Receiver"] });
    expect(el.shadowRoot.querySelectorAll(".r")).toHaveLength(1);
    expect(el.shadowRoot.querySelector(".sv .bad").textContent).toContain("Receiver");
    el.hass = { ...h, states: { ...h.states, "sensor.adsb": ent("sensor.adsb", "unavailable") } };
    await el.updateComplete;
    expect(el.shadowRoot.textContent).toContain("isn’t answering");
    expect(el.shadowRoot.querySelectorAll(".r")).toHaveLength(0);
  });
  it("draws a bar for each hour heard, unless turned off", async () => {
    const h = hass({ receiver_now: Date.now() / 1000, hours: [5, null, 0, 9] });
    expect((await mount(h)).shadowRoot.querySelectorAll(".day rect")).toHaveLength(2);
    expect((await mount(h, { graph: false })).shadowRoot.querySelector(".day")).toBeNull();
  });
  it("says where the sensor comes from when it is missing", async () => {
    expect((await mount(hassOf([]))).shadowRoot.textContent).toContain("wasn't found");
  });
});
