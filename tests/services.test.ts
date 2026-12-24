import { afterEach, describe, expect, it } from "vitest";
import "../src/index";
import { kumaIndex, percent, sectionsOf, summaryOf, topServices, watchedOf, webUrl, type ServicesConfig } from "../src/cards/services/logic";

const NOW = Date.parse("2026-12-24T12:00:00Z");
/** monitors: name -> [status, minutes since it changed] */
function kuma(monitors: Record<string, [string, number?]>) {
  const states: any = {}, entities: any = {}, devices: any = {};
  for (const [name, [status, min = 5]] of Object.entries(monitors)) {
    const slug = name.toLowerCase().replace(/ /g, "_"), dev = `d_${slug}`;
    devices[dev] = { name };
    const at = new Date(NOW - min * 60_000).toISOString();
    for (const [key, state, unit] of [["status", status], ["response_time", "0.038", "s"], ["uptime_30d", "99.97", "%"], ["type", name === "All" ? "group" : "http"], ["url", `https://${slug}.test/`]]) {
      const id = `sensor.${slug}_${key}`;
      entities[id] = { platform: "uptime_kuma", device_id: dev, translation_key: key };
      states[id] = { entity_id: id, state, attributes: unit ? { unit_of_measurement: unit } : {}, last_changed: at, last_updated: at };
    }
  }
  return { states, entities, devices } as any;
}
const cfg: ServicesConfig = { type: "x", sections: [
  { name: "Public", host: "10.0.0.2", route: ["Edge", { name: "Tunnel", monitor: "CF tunnel" }], services: [{ name: "Blog", address: "https://blog.test/", port: 80 }, { name: "API", monitor: false }] },
  { name: "Private", route: [{ any: [{ name: "DNS", when: "At home" }, { name: "VPN", when: "Away" }] }], services: ["Photos", { name: "Films", monitor: "sensor.films_status" }] }] };
const ok = { Edge: ["up"], "CF tunnel": ["up"], DNS: ["up"], VPN: ["up"], Blog: ["up"], Photos: ["up"], Films: ["up"] } as Record<string, [string, number?]>;
const build = (over: Record<string, [string, number?]> = {}, c = cfg) => { const h = kuma({ ...ok, ...over }), ix = kumaIndex(h); return { h, ix, s: sectionsOf(h, c, ix, NOW) }; };

describe("services", () => {
  it("finds monitors by name, by another name or by status sensor", () => {
    const { s } = build();
    expect(s.map((x) => [x.up, x.checked])).toEqual([[1, 1], [2, 2]]);
    expect(s[0].services[0]).toMatchObject({ text: "Up", response: "38 ms", uptime: "99.9%", period: "30 days", entity: "sensor.blog_status" });
    expect(s[0].services[0].rows).toEqual([{ label: "Address", text: "blog.test", note: "", url: "https://blog.test/" }, { label: "Port", text: "80", note: "", url: "http://10.0.0.2:80" }]);
    expect(s[0].services[1].text).toBe("Not checked by Kuma");
    expect(summaryOf(s, true)).toEqual({ text: "Nothing is down", tone: "good" });
  });
  it("blames the step that is down, not the services behind it", () => {
    const { s } = build({ "CF tunnel": ["down"], Blog: ["down"], Films: ["down", 125] });
    expect(s[0].brokenBy).toBe("Tunnel");
    expect(s[0].services.map((x) => x.text)).toEqual(["Cut off: Tunnel is down", "Cut off: Tunnel is down"]);
    expect(s[1].services[1].text).toBe("Down for 2 h");
    expect(summaryOf(s, true).text).toBe("Tunnel is down, so Public is cut off. Films is down too");
  });
  it("keeps a section reachable while one of two ways in is up", () => {
    expect(build({ DNS: ["down"] }).s[1].brokenBy).toBeUndefined();
    expect(build({ DNS: ["down"], VPN: ["down"] }).s[1].brokenBy).toBe("DNS and VPN");
  });
  it("doesn't call a missing or silent monitor up", () => {
    const { s } = build({ Photos: ["unavailable"], Films: ["pending"] });
    expect(s[1].services.map((x) => x.text)).toEqual(["No status", "Checking again"]);
    expect(s[1].up).toBe(0);
    const none = sectionsOf({ states: {} } as any, cfg, kumaIndex({ states: {} } as any), NOW);
    expect(summaryOf(none, false).text).toMatch(/Add the Uptime Kuma integration/);
  });
  it("lists every monitor but groups when nothing is set up", () => {
    const { s, ix } = build({ All: ["up"] }, { type: "x" });
    expect(s[0].services.map((x) => x.name)).toEqual(["Blog", "CF tunnel", "DNS", "Edge", "Films", "Photos", "VPN"]);
    expect(watchedOf(cfg, ix)).toContain("sensor.cf_tunnel_status");
    expect(watchedOf(cfg, ix)).not.toContain("sensor.edge_response_time");
  });
  it("puts trouble first on the panel, then favourites", () => {
    const { s } = build({ Films: ["down"] });
    expect(topServices(s, { type: "x", count: 3, favourites: ["photos"] }).map((x) => x.name)).toEqual(["Films", "Photos", "Blog"]);
  });
  it("rounds uptime down and only links to web addresses", () => {
    expect([percent(100), percent(99.99), percent(98)]).toEqual(["100%", "99.9%", "98.0%"]);
    expect(webUrl("javascript:alert(1)")).toBe("https://javascript:alert(1)");
  });
});

describe("services cards", () => {
  afterEach(() => { document.body.innerHTML = ""; });
  const mount = async (tag: string, c: any, hass: any) => { const el = document.createElement(tag) as any; el.setConfig(c); el.hass = hass; document.body.append(el); await el.updateComplete; return el; };
  it("filters by section and follows status changes only", async () => {
    const h = kuma(ok), el = await mount("halo-services-card", cfg, h), q = (s: string) => [...el.shadowRoot.querySelectorAll(s)] as HTMLElement[];
    expect(q(".svc")).toHaveLength(4);
    q(".tabs button")[2].click(); await el.updateComplete;
    expect(q("section")).toHaveLength(1);
    el.hass = { ...h, states: { ...h.states, "sensor.other": {} } };
    expect(el.isUpdatePending).toBe(false);
    el.hass = { ...h, states: { ...h.states, "sensor.photos_status": { ...h.states["sensor.photos_status"], state: "down" } } };
    await el.updateComplete;
    expect(q(".top p")[0].textContent).toBe("Photos is down");
  });
  it("shows the panel card, and picks up monitors added later", async () => {
    const el = await mount("nsp-services-card", { ...cfg, count: 2 }, { states: {}, entities: {}, devices: {} });
    expect(el.shadowRoot.textContent).toContain("Add the Uptime Kuma integration");
    el.hass = kuma(ok); await el.updateComplete;
    expect(el.shadowRoot.querySelector(".big").textContent).toBe("3 of 3");
    expect(el.shadowRoot.querySelectorAll(".r")).toHaveLength(2);
  });
  it("explains a config it can't use", () => {
    expect(() => (document.createElement("halo-services-card") as any).setConfig({ type: "x", sections: [{ name: "A", services: [{}] }] })).toThrow(/needs a name/);
  });
});
