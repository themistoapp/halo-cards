import { afterEach, describe, expect, it } from "vitest";
import "../src/index";
import { panelLit, tailwindIndex, tailwindView, wifiBars, type NspTailwindConfig } from "../src/cards/nsp/tailwind-logic";
import { ent } from "./helpers";

const NOW = Date.parse("2026-12-24T18:00:00Z"), cfg: NspTailwindConfig = { type: "x" };
const HUB = { boards_online: "1", boards_total: "2", version: "2026.12.24-abc1234", started: "2026-12-24T15:00:00+00:00" };
const KITCHEN = { online: "on", cards: "5", firmware: "tailwind-fw-3.0.0", wifi_signal: "-63", uptime: "25.3", last_seen: "2026-12-24T17:59:50+00:00" };
const HALL = { online: "off", cards: "unknown", firmware: "unknown", wifi_signal: "unknown", uptime: "unknown", last_seen: "unknown" };

/** Devices as [id, name, via, values by translation key]. */
function home(...list: [string, string, string | null, Record<string, string>][]): any {
  const states: any = {}, entities: any = {}, devices: any = {};
  for (const [id, name, via, values] of list) {
    devices[id] = { name, via_device_id: via };
    for (const [key, state] of Object.entries(values)) {
      const e = `${key === "online" ? "binary_sensor" : "sensor"}.${id}_${key}`;
      states[e] = ent(e, state, key === "uptime" ? { unit_of_measurement: "h" } : {});
      entities[e] = { platform: "homelab", device_id: id, translation_key: key };
    }
  }
  return { states, entities, devices };
}
const both = (kitchen: object = {}, hall: object = {}, hub: object = {}) =>
  home(["h", "Tailwind", null, { ...HUB, ...hub }], ["b2", "Tailwind Hall", "h", { ...HALL, ...hall }], ["b1", "Tailwind Kitchen", "h", { ...KITCHEN, ...kitchen }], ["rx", "ADS-B receiver", null, { aircraft: "3" }]);
const view = (h: any, c: Partial<NspTailwindConfig> = {}) => tailwindView(h, { ...cfg, ...c }, tailwindIndex(h, c.device), NOW);

describe("NSP Tailwind", () => {
  it("finds the server and its boards, online first", () => {
    const v = view(both());
    expect(v).toMatchObject({ found: true, answering: true, online: 1, total: 2, version: "2026.12.24-abc1234", running: "3 h" });
    expect(v.boards.map((b) => [b.name, b.online, b.cards, b.text, b.tone, b.bars])).toEqual([["Kitchen", true, 5, "Firmware 3.0.0 · up 25 h", "", 3], ["Hall", false, undefined, "Never connected", "quiet", undefined]]);
  });
  it("says how long a board has been gone, without its old figures", () => {
    const b = view(both({ online: "off", last_seen: "2026-12-21T17:00:00+00:00" })).boards.find((x) => x.name === "Kitchen");
    expect(b).toMatchObject({ text: "Offline, last seen 3 days ago", tone: "bad", cards: undefined, dbm: undefined });
  });
  it("shows only the boards named, in that order, and drops ones that have been removed", () => {
    expect(view(both(), { boards: ["hall", "Kitchen", "Nope"] }).boards.map((b) => b.name)).toEqual(["Hall", "Kitchen"]);
    expect(view(both({}, { online: "unavailable" })).boards.map((b) => b.name)).toEqual(["Kitchen"]);
  });
  it("picks a server with boards, or the one chosen", () => {
    const h = home(["old", "Tailwind", null, { boards_online: "3", boards_total: "3" }], ["h", "Tailwind", null, HUB], ["b1", "Tailwind Kitchen", "h", KITCHEN]);
    expect(view(h).total).toBe(2);
    expect(view(h, { device: "old" })).toMatchObject({ total: 3, boards: [], version: undefined });
    expect(view(h, { device: "gone" }).found).toBe(false);
  });
  it("lights digits, and counts Wi-Fi bars", () => {
    expect([panelLit(undefined).size, panelLit(1).size, panelLit(18).size, panelLit(500).size]).toEqual([0, 8, 21, panelLit(99).size]);
    expect([-50, -63, -70, -90].map(wifiBars)).toEqual([4, 3, 2, 1]);
  });
});

describe("NSP Tailwind card", () => {
  afterEach(() => { document.body.innerHTML = ""; });
  const mount = async (h: any, c: object = {}) => { const el = document.createElement("nsp-tailwind-card") as any; el.setConfig({ ...cfg, ...c }); el.hass = h; document.body.append(el); await el.updateComplete; return el; };
  const text = (el: any) => el.shadowRoot.textContent.replace(/\s+/g, " ");
  it("draws a row for each board and follows changes", async () => {
    const h = both(), el = await mount(h);
    expect(el.shadowRoot.querySelectorAll(".b")).toHaveLength(2);
    expect(text(el)).toContain("5 cards");
    el.hass = { ...h, states: { ...h.states, "sensor.b1_cards": ent("sensor.b1_cards", "6") } };
    await el.updateComplete;
    expect(text(el)).toContain("6 cards");
  });
  it("ticks while any board is online", async () => {
    const ticks = async (online: string) => { const h = both() as any; for (const k in h.states) if (k.endsWith("boards_online")) h.states[k] = ent(k, online); return (await mount(h)).shadowRoot.querySelector("nsp-status").ticks; };
    expect(await ticks("1")).toEqual([{ name: "1 of 2 online", health: "up" }]);
    expect(await ticks("0")).toEqual([{ name: "0 of 2 online", health: "down" }]);
  });
  it("explains a missing server, one that isn't answering, and a missing token", async () => {
    expect(text(await mount({ states: {} }))).toContain("No Tailwind server found");
    const down = both(); for (const k in down.states) down.states[k] = ent(k, "unavailable");
    expect((await mount(down)).shadowRoot.querySelector("nsp-status").ticks).toEqual([{ name: "Not answering", health: "down" }]);
    expect(text(await mount(home(["h", "Tailwind", null, { boards_online: "1", boards_total: "2" }])))).toContain("diagnostics token");
  });
  it("shows the board's picture, asks for each new one, and falls back to the count", async () => {
    const pic = (state: string) => ent("image.b1_preview", state, { entity_picture: "/api/image_proxy/image.b1_preview?token=a" });
    const h = both({ preview: "x" }), img = (el: any) => el.shadowRoot.querySelector("img.led");
    h.entities["image.b1_preview"] = h.entities["sensor.b1_preview"]; delete h.entities["sensor.b1_preview"];
    h.states["image.b1_preview"] = pic("2026-12-24T17:59:00+00:00");
    const el = await mount(h);
    expect(img(el).getAttribute("src")).toBe("/api/image_proxy/image.b1_preview?token=a&_ts=2026-12-24T17%3A59%3A00%2B00%3A00");
    expect(el.shadowRoot.querySelectorAll("svg.led")).toHaveLength(1);
    img(el).dispatchEvent(new Event("error")); await el.updateComplete;
    expect(img(el)).toBeNull();
    el.hass = { ...h, states: { ...h.states, "image.b1_preview": pic("2026-12-24T18:00:00+00:00") } }; await el.updateComplete;
    expect(img(el).getAttribute("src")).toContain("18%3A00%3A00");
    for (const gone of [{ "image.b1_preview": ent("image.b1_preview", "unavailable") }, { "binary_sensor.b1_online": ent("binary_sensor.b1_online", "off") }]) {
      el.hass = { ...h, states: { ...h.states, ...gone } }; await el.updateComplete;
      expect(img(el)).toBeNull();
    }
  });
  it("opens a board's own entity", async () => {
    const el = await mount(both()); let got = "";
    el.addEventListener("hass-more-info", (e: any) => { got = e.detail.entityId; });
    el.shadowRoot.querySelector(".b").click();
    expect(got).toBe("binary_sensor.b1_online");
  });
});
