import { afterEach, expect, it } from "vitest";
import "../src/index";
import { ent, hassOf } from "./helpers";

const mount = async (tag: string, cfg: object, list: ReturnType<typeof ent>[]) => { const el = document.createElement(tag) as any; el.setConfig({ type: `custom:${tag}`, ...cfg }); el.hass = hassOf(list); document.body.append(el); await el.updateComplete; return (s: string) => { const x = el.shadowRoot.querySelector(s); return x?.localName === "nsp-status" ? x.ticks.map((k: any) => k.name).join() : x?.textContent; }; };
afterEach(() => { document.body.innerHTML = ""; });

it("puts each card's name and how things stand in the same title bar", async () => {
  const w = await mount("nsp-weather-card", { pressure: "sensor.p", uptime: "sensor.u" }, [ent("sensor.p", "1008", { unit_of_measurement: "hPa" }), ent("sensor.u", "50", { unit_of_measurement: "h" })]);
  expect([w(".ttl b"), w("nsp-status")]).toEqual(["Weather station", "Online"]);
  const e = await mount("nsp-energy-card", { battery_soc: "sensor.s", battery_power: "sensor.b" }, [ent("sensor.s", "64"), ent("sensor.b", "-780", { unit_of_measurement: "W" })]);
  expect([e(".ttl b"), e(".ttl span")]).toEqual(["EcoFlow", "Charging · 780 W"]);
  const f = await mount("nsp-flights-card", { entity: "sensor.a", name: "Planes" }, [ent("sensor.a", "unavailable")]);
  expect([f(".ttl b"), f("nsp-status")]).toEqual(["Planes", "Ultrafeeder"]);
});

it("opens the details on a tap, without opening the card's own link, and closes again", async () => {
  const s = document.createElement("nsp-status") as any; let passed = 0;
  s.ticks = [{ name: "FR24", health: "down" }]; s.rows = [{ label: "FR24", value: "Not connected", bad: true }];
  document.body.append(s); document.body.addEventListener("click", () => passed++);
  const button = () => s.shadowRoot.querySelector("button"), pop = () => s.shadowRoot.querySelector(".pop")?.textContent;
  await s.updateComplete; expect(pop()).toBeUndefined();
  button().click(); await s.updateComplete; expect(pop()).toContain("Not connected"); expect(passed).toBe(0);
  window.dispatchEvent(new Event("pointerdown")); await s.updateComplete; expect(pop()).toBeUndefined();
  s.rows = []; await s.updateComplete; expect(button().disabled).toBe(true);
});
