import { afterEach, describe, expect, it, vi } from "vitest";
import "../src/index";
import { arrivedText, average, findMeter, guessMeter, loadUsage, niceMax, reachText, startOfDay } from "../src/cards/nsp/usage-logic";
import { ent, hassOf } from "./helpers";

const NOW = new Date(2026, 11, 25, 14, 30).getTime(), day = (n: number) => startOfDay(NOW, n);
const USE = "sensor.dcc_smart_gas_meter_usage_today", COST = "sensor.dcc_smart_gas_meter_cost_today";
const states = [ent(USE, "12.3", { unit_of_measurement: "kWh", device_class: "energy", state_class: "total_increasing" }), ent(COST, "0.8", { unit_of_measurement: "GBP" }),
  ent("sensor.electric_usage_today", "4", { unit_of_measurement: "kWh", state_class: "total_increasing" })];
const rows = (...v: (number | null)[]) => v.map((change, i) => ({ start: day(i - v.length + 1), change }));
const home = (ws: Record<string, unknown> = {}, list = states) => {
  const calls: any[] = [], h = hassOf(list) as any;
  h.config = { currency: "GBP" }; h.locale = { language: "en-GB" };
  const answers: Record<string, unknown> = { "energy/get_prefs": { energy_sources: [{ type: "gas", stat_energy_from: USE, stat_cost: null }] }, "energy/info": { cost_sensors: { [USE]: "sensor.made_by_ha" } },
    "recorder/get_statistics_metadata": [{ statistic_id: USE, statistics_unit_of_measurement: "kWh" }, { statistic_id: "sensor.made_by_ha" }, { statistic_id: COST }],
    "recorder/statistics_during_period": { [USE]: rows(20, 40, 12), "sensor.made_by_ha": rows(1.5, 2.5, 0.9), [COST]: rows(1, 2, 3) }, ...ws };
  h.callWS = async (m: any) => { calls.push(m); const a = answers[m.type]; if (a instanceof Error) throw a; return a; };
  return Object.assign(h, { calls });
};
afterEach(() => { vi.useRealTimers(); document.body.innerHTML = ""; localStorage.clear(); });

describe("NSP Usage", () => {
  it("finds the meter: as set, from the Energy dashboard, or by its name", async () => {
    expect(await findMeter(home(), { type: "x" })).toEqual({ use: USE, cost: "sensor.made_by_ha" });
    expect(await findMeter(home(), { type: "x", entity: "sensor.a", cost: "sensor.b" })).toEqual({ use: "sensor.a", cost: "sensor.b" });
    expect(await findMeter(home({ "energy/get_prefs": { energy_sources: [{ type: "gas", stat_energy_from: USE, stat_cost: COST }] } }), { type: "x" })).toEqual({ use: USE, cost: COST });
    const none = { "energy/get_prefs": new Error("none"), "energy/info": new Error("none") };
    expect(await findMeter(home(none), { type: "x" })).toEqual({ use: USE, cost: COST });
    expect(await findMeter(home(none, [states[2]]), { type: "x" })).toBeUndefined();
    expect(guessMeter(hassOf([ent("sensor.gasoline_total", "1", { unit_of_measurement: "kWh", state_class: "total" })]))).toBeUndefined();
  });
  it("draws HomeLab's dated history rather than its sensor", async () => {
    const lab = ent("sensor.gas_meter_gas_today", "unknown", { use_statistic: "homelab:gas_a_energy", cost_statistic: "homelab:gas_a_cost", latest: "x" }), m = { use: "homelab:gas_a_energy", cost: "homelab:gas_a_cost", entity: lab.entity_id };
    expect(await findMeter(home({}, [...states, lab]), { type: "x" })).toEqual(m);
    expect(await findMeter(home({}, [...states, lab]), { type: "x", entity: lab.entity_id })).toEqual(m);
    expect((await findMeter(home({}, [...states, lab]), { type: "x", entity: USE }))!.use).toBe(USE);
    expect([reachText(day(0)), reachText(day(0) + 13.5 * 3600_000)]).toEqual(["End of Thu 24 Dec", "Fri 25 Dec, 13:30"]);
  });
  it("adds up days from the statistics", async () => {
    const h = home(), u = (await loadUsage(h, { use: USE, cost: COST }, 7, NOW))!;
    expect(u.days).toHaveLength(7);
    expect([u.unit, u.use.get(day(-1)), u.use.get(day(-5)), u.cost!.get(day(0))]).toEqual(["kWh", 40, undefined, 3]);
    expect(average(u.days, u.use, NOW)).toBe(30);
    expect(h.calls[1]).toMatchObject({ period: "day", types: ["change"], start_time: new Date(day(-6)).toISOString() });
    expect((await loadUsage(home({ "recorder/get_statistics_metadata": [{ statistic_id: USE, statistics_unit_of_measurement: "m³" }] }), { use: USE, cost: COST }, 7, NOW))).toMatchObject({ unit: "m³", cost: undefined });
    expect(await loadUsage(home({ "recorder/get_statistics_metadata": [] }), { use: USE }, 7, NOW)).toBeUndefined();
    expect([0, 3, 21, 26].map(niceMax)).toEqual([1, 5, 25, 50]);
  });
  it("says when new data arrived, shorter as the card narrows", () => {
    const at = (d: number) => new Date(2026, 11, d, 6, 40).getTime(), t = (d: number) => [456, 342, 224].map((w) => arrivedText(at(d), NOW, w));
    expect(t(25)).toEqual(["New data today 06:40", "Today 06:40", "06:40"]);
    expect(t(24)).toEqual(["New data yesterday 06:40", "Yesterday 06:40", "24 Dec"]);
    expect(t(20)).toEqual(["New data 20 Dec 06:40", "20 Dec 06:40", "20 Dec"]);
  });
});

describe("NSP Usage card", () => {
  const mount = async (h: any, c: object = {}) => {
    vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
    const el = document.createElement("nsp-usage-card") as any; el.setConfig({ type: "x", ...c }); el.hass = h; document.body.append(el);
    await new Promise((r) => setTimeout(r, 20)); await el.updateComplete; return el;
  };
  const figs = (el: any) => [...el.shadowRoot.querySelectorAll(".stats > div")].map((d: any) => d.querySelector(".lab").textContent + " " + d.querySelector(".big").textContent);
  it("shows today, another day on a tap, and money, which it remembers", async () => {
    const el = await mount(home());
    expect(figs(el)).toEqual(["Today 12.0kWh", "Average 30.0kWh", "Total 72.0kWh"]);
    el.shadowRoot.querySelectorAll(".day")[5].dispatchEvent(new Event("click")); await el.updateComplete;
    expect(figs(el)[0]).toBe("Yesterday 40.0kWh");
    el.shadowRoot.querySelectorAll(".seg button")[1].click(); await el.updateComplete;
    expect(figs(el)).toEqual(["Yesterday £2.50", "Average £2.00", "Total £4.90"]);
    expect(figs(await mount(home()))[0]).toBe("Today £0.90");
  });
  it("adds the standing charge to the money, unless told not to", async () => {
    const lab = ent("sensor.gas_meter_gas_today", "1", { use_statistic: USE, cost_statistic: COST, standing_statistic: "homelab:s", latest: new Date(NOW).toISOString() });
    const ws = { "recorder/get_statistics_metadata": [{ statistic_id: USE, statistics_unit_of_measurement: "kWh" }, { statistic_id: COST }, { statistic_id: "homelab:s" }],
      "recorder/statistics_during_period": { [USE]: rows(20, 40, 12), [COST]: rows(1, 2, 3), "homelab:s": rows(0.3, 0.3, 0.3) } };
    const el = await mount(home(ws, [lab]), { unit: "cost" });
    expect(figs(el)).toEqual(["Today £3.30", "Average £1.80", "Total £6.90"]);
    expect([el.shadowRoot.querySelector(".note").textContent, el.shadowRoot.querySelectorAll(".fixed").length]).toEqual(["£0.30 standing", 3]);
    const off = await mount(home(ws, [lab]), { unit: "cost", standing: false });
    expect(figs(off)[0]).toBe("Today £3.00");
    el.shadowRoot.querySelector(".seg button").click(); await el.updateComplete;
    expect(el.shadowRoot.querySelectorAll(".fixed").length).toBe(0);
  });
  it("leaves the switch out without a cost, and explains what is missing", async () => {
    const plain = await mount(home({ "energy/info": {}, "recorder/get_statistics_metadata": [{ statistic_id: USE }] }));
    expect(plain.shadowRoot.querySelector(".seg")).toBeNull();
    const text = async (ws: object, list = states) => (await mount(home(ws as any, list))).shadowRoot.querySelector(".empty").textContent;
    expect(await text({ "energy/get_prefs": new Error("x") }, [])).toContain("Choose your gas sensor");
    expect(await text({ "recorder/get_statistics_metadata": [] })).toContain("no history");
    expect(await text({ "recorder/statistics_during_period": new Error("x") })).toContain("Waiting");
    const lab = ent("sensor.gas_meter_gas_today", "unknown", { use_statistic: USE, cost_statistic: COST, latest: new Date(day(0)).toISOString(), arrived: new Date(NOW - 3600_000).toISOString() });
    const dated = (await mount(home({}, [lab]))).shadowRoot.querySelector("nsp-status");
    expect(dated.ticks[0]).toMatchObject({ health: "up", name: expect.stringContaining("13:30") });
    expect(dated.rows).toEqual([{ label: "Latest data", value: "End of Thu 24 Dec" }]);
    const off = await mount(home({}, [ent(USE, "unavailable")]));
    expect(off.shadowRoot.querySelector("nsp-status").ticks).toEqual([{ name: "No reading", health: "down" }]);
  });
});
