import { afterEach, describe, expect, it, vi } from "vitest";
import "../src/index";
import { nspEnergyView, power } from "../src/cards/nsp/energy-logic";
import { ent, hassOf } from "./helpers";

const W = { unit_of_measurement: "W" };
const cfg = { type: "custom:nsp-energy-card", battery_soc: "sensor.soc", battery_power: "sensor.bat", solar_power: "sensor.sun", grid_power: "sensor.grid", home_power: "sensor.home", reserve_entity: "number.rsv", mode_entity: "select.mode" };
const list = (soc: string, bat: string, grid = "-260", rsv = "30", mode = "Self-powered") => [ent("sensor.soc", soc, { unit_of_measurement: "%" }), ent("sensor.bat", bat, W), ent("sensor.sun", "1420", W), ent("sensor.grid", grid, W), ent("sensor.home", "380", W),
  ent("number.rsv", rsv, { min: 5, max: 95, step: 5 }), ent("select.mode", mode, { options: ["Self-powered", "AI"] })];
const view = (l: ReturnType<typeof list>, over = {}) => nspEnergyView(hassOf(l), { ...cfg, ...over });

async function mount(l: ReturnType<typeof list>, over = {}) {
  const calls: unknown[][] = [], el = document.createElement("nsp-energy-card") as any;
  const hass = (x: typeof l) => ({ ...hassOf(x), callService: async (...a: unknown[]) => { calls.push(a); } });
  el.setConfig({ ...cfg, ...over }); el.hass = hass(l); document.body.append(el); await el.updateComplete;
  return { el, calls, $: (s: string) => el.shadowRoot.querySelector(s), all: (s: string) => [...el.shadowRoot.querySelectorAll(s)] as any[], update: async (x: typeof l) => { el.hass = hass(x); await el.updateComplete; } };
}
afterEach(() => { document.body.innerHTML = ""; vi.useRealTimers(); });

describe("NSP energy view", () => {
  it("reads power in W, then kW", () => {
    expect([power(0.38), power(-0.9994), power(0.9996), power(1.42)]).toEqual([["380", "W"], ["999", "W"], ["1.0", "kW"], ["1.4", "kW"]]);
  });
  it("says what the battery is doing and colours the strip", () => {
    const f = (v: ReturnType<typeof view>) => [v.status, v.detail, v.strip];
    expect(f(view(list("64", "-780")))).toEqual(["Charging", "780 W", "good"]);
    expect(f(view(list("71", "640")))).toEqual(["Discharging", "640 W", "ink"]);
    expect(f(view(list("30", "0")))).toEqual(["At reserve", "Holding for backup", "warn"]);
    expect(f(view(list("64", "0")))).toEqual(["Idle", "", "good"]);
    expect(f(view(list("64", "780"), { battery_invert: true }))).toEqual(["Charging", "780 W", "good"]);
    expect(view(list("unavailable", "unavailable")).status).toBe("Unavailable");
  });
  it("names the grid by its direction and greys idle flows", () => {
    expect(view(list("64", "0")).readings.map((r) => [r.label, r.value, r.unit])).toEqual([["Solar", "1.4", "kW"], ["To grid", "260", "W"], ["House", "380", "W"]]);
    expect(view(list("64", "0", "260")).readings[1].label).toBe("From grid");
    expect(view(list("64", "0", "3")).readings[1]).toMatchObject({ label: "Grid", live: false });
    expect(view(list("64", "0", "unavailable")).readings).toHaveLength(2);
  });
});

describe("NSP energy card", () => {
  it("shows the charge as the main figure and fills the strip, with no reserve mark on it", async () => {
    const c = await mount(list("64", "-780"));
    expect(c.$(".fig").textContent).toBe("64%");
    expect(c.$(".led").children).toHaveLength(1);
    expect(c.$(".led i").style.height).toBe("64%");
  });
  it("opens the reserve slider from its button and sends the value once, on release", async () => {
    vi.useFakeTimers();
    const c = await mount(list("64", "-780"));
    expect(c.$(".pop")).toBeNull();
    c.$(".rb").click(); await c.el.updateComplete;
    const r = c.$(".pop input");
    expect([r.min, r.max, r.step, r.value]).toEqual(["5", "95", "5", "30"]);
    r.value = "45"; r.dispatchEvent(new Event("input")); await c.el.updateComplete;
    expect([c.$(".pop b").textContent, c.calls.length]).toEqual(["45%", 0]);
    // A reading that arrives mid-drag leaves the slider alone.
    await c.update(list("65", "-780")); expect(c.$(".pop b").textContent).toBe("45%");
    r.dispatchEvent(new Event("change")); await c.el.updateComplete;
    expect(c.calls).toEqual([["number", "set_value", { entity_id: "number.rsv", value: 45 }]]);
    c.$(".ok").click(); await c.el.updateComplete;
    expect(c.$(".pop")).toBeNull(); expect(c.$(".rb").textContent).toContain("45%");
    vi.advanceTimersByTime(8000); await c.el.updateComplete;
    expect(c.$(".rb").textContent).toContain("30%");
  });
  it("closes by itself after 10 seconds", async () => {
    vi.useFakeTimers();
    const c = await mount(list("64", "-780"));
    c.$(".rb").click(); await c.el.updateComplete;
    vi.advanceTimersByTime(9900); await c.el.updateComplete; expect(c.$(".pop")).not.toBeNull();
    vi.advanceTimersByTime(200); await c.el.updateComplete; expect(c.$(".pop")).toBeNull();
  });
  it("switches mode at once", async () => {
    const c = await mount(list("64", "-780")), [self, ai] = c.all(".md button");
    self.click(); expect(c.calls).toHaveLength(0);
    ai.click(); await c.el.updateComplete;
    expect(c.calls).toEqual([["select", "select_option", { entity_id: "select.mode", option: "AI" }]]);
    expect(ai.getAttribute("aria-checked")).toBe("true");
  });
  it("leaves out what isn't there", async () => {
    const c = await mount([ent("sensor.soc", "64", {})]);
    expect([c.$(".bar"), c.$(".rs")]).toEqual([null, null]); expect(c.$(".fig").textContent).toBe("64%");
    expect((await mount([], { battery_soc: undefined, battery_power: undefined })).$(".empty")).not.toBeNull();
  });
});
