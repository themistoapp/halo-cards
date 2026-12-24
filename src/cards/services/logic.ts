import type { ActionConfig } from "../../shared/actions";
import type { HassEntity, HomeAssistant } from "../../shared/types";

// Services checked by Uptime Kuma, through Home Assistant's own integration. It makes one device per monitor, named after
// the monitor, with a sensor each for its status, response time and (switched off until you enable it) uptime.

export interface ServiceLink { label?: string; text?: string; url?: string }
export interface ServiceItem {
  name: string;
  /** The Kuma monitor's name or its status sensor, when it isn't the service's own name. false: nothing checks it. */
  monitor?: string | false;
  icon?: string;
  /** A colour behind the icon, for black artwork. */
  icon_background?: string;
  address?: string;
  port?: number | string;
  port_note?: string;
  /** Where the port is, for its link: an IP address or name, with https:// in front if it needs it. */
  host?: string;
  group?: string;
  links?: ServiceLink[];
}
export interface RouteStep {
  name?: string;
  monitor?: string | false;
  /** Shown before an alternative, such as "At home". */
  when?: string;
  /** Alternatives: traffic gets through while any of them is up. */
  any?: (string | RouteStep)[];
}
export interface ServiceSection {
  name: string;
  route?: (string | RouteStep)[];
  /** What the address is called on the cards (default "Address"). */
  address_label?: string;
  host?: string;
  services?: (string | ServiceItem)[];
}
export interface ServicesConfig {
  type: string;
  name?: string;
  /** Left out: every monitor Kuma has. */
  sections?: ServiceSection[];
}
export interface NspServicesConfig extends ServicesConfig {
  /** Services to list, anything down first (default 4). */
  count?: number;
  /** Which to list when nothing is down (default: the first ones). */
  favourites?: string[];
  /** The routes above the list (default on). */
  routes?: boolean;
  tap_action?: ActionConfig;
}

export type Health = "up" | "down" | "pending" | "maintenance" | "unknown" | "none";
export interface Monitor { name: string; status: string; response?: string; uptime30?: string; uptime1?: string; type?: string; url?: string; port?: string }
export interface KumaIndex { byName: Map<string, Monitor>; byStatus: Map<string, Monitor> }
export interface Step { name: string; when?: string; health: Health; any?: Step[] }
export interface Service {
  name: string; group: string; health: Health; text: string; cut: boolean; response: string; uptime: string; period: string;
  icon?: string; iconBackground?: string; entity?: string; rows: { label: string; text: string; note: string; url?: string }[];
}
export interface Section { name: string; route: Step[]; brokenBy?: string; services: Service[]; up: number; checked: number }

const KEYS: Record<string, keyof Monitor> = { status: "status", response_time: "response", uptime_30d: "uptime30", uptime_1d: "uptime1", type: "type", url: "url", port: "port" };
const norm = (s: string) => s.trim().toLowerCase();
type Registry = Record<string, { device_id?: string; translation_key?: string; platform?: string }>;

/** Every Kuma monitor, by its name and by its status sensor. */
export function kumaIndex(hass: HomeAssistant): KumaIndex {
  const devices = new Map<string, Partial<Monitor>>();
  for (const [id, e] of Object.entries((hass.entities ?? {}) as Registry)) {
    const key = e.platform === "uptime_kuma" && e.device_id ? KEYS[e.translation_key ?? ""] : undefined;
    if (!key) continue;
    const m = devices.get(e.device_id!) ?? {};
    m[key] = id;
    devices.set(e.device_id!, m);
  }
  const byName = new Map<string, Monitor>(), byStatus = new Map<string, Monitor>();
  for (const [device, m] of devices) {
    if (!m.status) continue;
    const d = hass.devices?.[device] as { name?: string; name_by_user?: string | null } | undefined;
    const full = { ...m, name: d?.name ?? m.status } as Monitor;
    byStatus.set(m.status, full);
    for (const n of [d?.name_by_user, d?.name]) if (n && !byName.has(norm(n))) byName.set(norm(n), full);
  }
  return { byName, byStatus };
}

/** The monitor for a service or step: the one named, or else the one that shares its name. */
export function monitorOf(ix: KumaIndex, name: string, monitor?: string | false): Monitor | undefined {
  if (monitor === false) return undefined;
  const want = monitor || name;
  // A status sensor also works by its id alone, whatever integration it comes from.
  if (want.startsWith("sensor.") || want.startsWith("binary_sensor.")) return ix.byStatus.get(want) ?? { name, status: want };
  return ix.byName.get(norm(want));
}

export function healthOf(s?: HassEntity): Health {
  switch (s?.state) {
    case "up": case "on": return "up";
    case "down": case "off": return "down";
    case "pending": case "maintenance": return s.state;
    default: return "unknown";
  }
}

/** "12 min", "3 h", "2 days". */
export function lasted(ms: number): string {
  const min = Math.floor(ms / 60_000);
  if (min < 1) return "less than a minute";
  if (min < 60) return `${min} min`;
  if (min < 48 * 60) return `${Math.floor(min / 60)} h`;
  return `${Math.floor(min / 1440)} days`;
}

/** Rounded down, so only a perfect record reads 100%. */
export const percent = (v: number) => (v >= 100 ? "100%" : `${(Math.floor(v * 10) / 10).toFixed(1)}%`);

const number = (hass: HomeAssistant, id?: string) => {
  const s = id ? hass.states[id] : undefined, v = s ? parseFloat(s.state) : NaN;
  return Number.isFinite(v) ? { v, unit: (s!.attributes.unit_of_measurement as string | undefined) ?? "" } : undefined;
};
const bare = (address: string) => address.replace(/^https?:\/\//i, "").replace(/\/$/, "");
/** Only ever a web address, whatever is typed. */
export const webUrl = (address: string) => (/^https?:\/\//i.test(address) ? address : `https://${address}`);
const portUrl = (host: string | undefined, port: string) => (host ? `${/^https?:\/\//i.test(host) ? host.replace(/\/$/, "") : `http://${host}`}:${port}` : undefined);

const stepOf = (hass: HomeAssistant, ix: KumaIndex, raw: string | RouteStep): Step => {
  const s = typeof raw === "string" ? { name: raw } : raw;
  if (s.any?.length) {
    const any = s.any.map((x) => stepOf(hass, ix, x)), has = (h: Health) => any.some((x) => x.health === h);
    return { name: s.name ?? any.map((x) => x.name).join(" and "), when: s.when, any, health: has("up") ? "up" : any.every((x) => x.health === "down") ? "down" : has("pending") ? "pending" : "unknown" };
  }
  const name = s.name ?? "", m = monitorOf(ix, name, s.monitor);
  return { name, when: s.when, health: m && hass.states[m.status] ? healthOf(hass.states[m.status]) : "none" };
};

/** With no sections set: every monitor, except the groups that only hold others. */
function everyMonitor(hass: HomeAssistant, ix: KumaIndex): ServiceSection[] {
  const state = (id?: string) => { const v = id ? hass.states[id]?.state : undefined; return v && v !== "unknown" && v !== "unavailable" ? v : undefined; };
  const services = [...ix.byStatus.values()].filter((m) => state(m.type) !== "group").sort((a, b) => a.name.localeCompare(b.name))
    .map((m): ServiceItem => ({ name: m.name, monitor: m.status, address: state(m.url), port: state(m.port) }));
  return services.length ? [{ name: "Monitors", services }] : [];
}

export function sectionsOf(hass: HomeAssistant, cfg: ServicesConfig, ix: KumaIndex, now: number): Section[] {
  return (cfg.sections ?? everyMonitor(hass, ix)).map((sec) => {
    const route = (sec.route ?? []).map((r) => stepOf(hass, ix, r));
    const brokenBy = route.find((r) => r.health === "down")?.name;
    const services = (sec.services ?? []).map((raw): Service => {
      const s = typeof raw === "string" ? { name: raw } : raw;
      const m = monitorOf(ix, s.name, s.monitor), st = m ? hass.states[m.status] : undefined;
      const health = st ? healthOf(st) : "none", cut = brokenBy !== undefined;
      const text = cut ? `Cut off: ${brokenBy} is down`
        : health === "down" ? `Down for ${lasted(now - Date.parse(st!.last_changed))}`
        : { up: "Up", pending: "Checking again", maintenance: "Maintenance", unknown: "No status", none: s.monitor ? "Monitor not found" : "Not checked by Kuma" }[health];
      const rt = number(hass, m?.response), u30 = number(hass, m?.uptime30), u1 = number(hass, m?.uptime1);
      const rows: Service["rows"] = [];
      if (s.address) rows.push({ label: sec.address_label ?? "Address", text: bare(s.address), note: "", url: webUrl(s.address) });
      for (const l of s.links ?? []) {
        const at = l.url ?? l.text;
        if (at) rows.push({ label: l.label ?? "Link", text: l.text ?? bare(at), note: "", url: l.url ? webUrl(l.url) : undefined });
      }
      if (s.port !== undefined && s.port !== "") rows.push({ label: "Port", text: String(s.port), note: s.port_note ?? "", url: portUrl(s.host ?? sec.host, String(s.port)) });
      return {
        name: s.name, group: s.group ?? "", health, cut, text, rows, icon: s.icon, iconBackground: s.icon_background, entity: st ? m!.status : undefined,
        response: health === "up" && !cut && rt ? `${Math.round(rt.v * (rt.unit === "s" ? 1000 : 1))} ms` : "",
        uptime: u30 ? percent(u30.v) : u1 ? percent(u1.v) : "", period: u30 ? "30 days" : "24 hours",
      };
    });
    const checked = services.filter((s) => s.health !== "none");
    return { name: sec.name, route, brokenBy, services, checked: checked.length, up: checked.filter((s) => s.health === "up" && !s.cut).length };
  });
}

/** Only what a card shows, so nothing else redraws it. */
export function watchedOf(cfg: ServicesConfig, ix: KumaIndex): string[] {
  const out = new Set<string>();
  const add = (m?: Monitor) => { if (m) for (const id of [m.status, m.response, m.uptime30, m.uptime1]) if (id) out.add(id); };
  const step = (raw: string | RouteStep) => {
    const s = typeof raw === "string" ? { name: raw } : raw;
    if (s.any?.length) s.any.forEach(step); else { const m = monitorOf(ix, s.name ?? "", s.monitor); if (m) out.add(m.status); }
  };
  if (!cfg.sections) ix.byStatus.forEach((m) => add(m));
  for (const sec of cfg.sections ?? []) {
    sec.route?.forEach(step);
    for (const s of sec.services ?? []) add(typeof s === "string" ? monitorOf(ix, s) : monitorOf(ix, s.name, s.monitor));
  }
  return [...out];
}

export type Tone = "good" | "warn" | "bad" | "quiet";
const names = (l: string[]) => (l.length > 3 ? `${l.length} services` : l.length > 1 ? `${l.slice(0, -1).join(", ")} and ${l[l.length - 1]}` : l[0]);

/** The one line that says how things are. */
export function summaryOf(sections: Section[], kuma: boolean): { text: string; tone: Tone } {
  const all = sections.flatMap((s) => s.services), cut = sections.find((s) => s.brokenBy !== undefined);
  const named = (h: Health) => [...new Set(all.filter((s) => s.health === h).map((s) => s.name))];
  const down = named("down"), pending = named("pending"), unknown = named("unknown");
  if (cut) {
    // A cut-off service's own trouble may just be the route's, so only the others are worth adding.
    const also = [...new Set(sections.filter((s) => s.brokenBy === undefined).flatMap((s) => s.services).filter((s) => s.health === "down").map((s) => s.name))];
    return { text: `${cut.brokenBy} is down, so ${cut.name} is cut off${also.length ? `. ${names(also)} ${also.length > 1 ? "are" : "is"} down too` : ""}`, tone: "bad" };
  }
  if (down.length) return { text: `${names(down)} ${down.length > 1 ? "are" : "is"} down`, tone: "bad" };
  if (!all.some((s) => s.health !== "none")) return { text: kuma ? "None of these has a monitor in Uptime Kuma" : "Add the Uptime Kuma integration to see what is up", tone: "quiet" };
  if (pending.length) return { text: `Kuma is checking ${names(pending)} again`, tone: "warn" };
  if (unknown.length) return { text: `No status for ${names(unknown)}`, tone: "warn" };
  return { text: "Nothing is down", tone: "good" };
}

export function toneOf(s: Service): Tone {
  if (s.cut) return "warn";
  return ({ up: "good", down: "bad", pending: "warn", maintenance: "warn", unknown: "quiet", none: "quiet" } as const)[s.health];
}

/** For the wall panel: trouble first, then your favourites, then the order they're listed in. */
export function topServices(sections: Section[], cfg: NspServicesConfig): Service[] {
  const all = sections.flatMap((s) => s.services), fav = (cfg.favourites ?? []).map(norm);
  const rank = (s: Service) => {
    if (s.health === "down") return 0;
    if (s.cut) return 1;
    if (s.health === "pending") return 2;
    const f = fav.indexOf(norm(s.name));
    return f >= 0 ? 3 + f : s.health === "none" ? 9999 : 9998;
  };
  return all.map((s, i) => ({ s, i, r: rank(s) })).sort((a, b) => a.r - b.r || a.i - b.i).slice(0, Math.max(0, cfg.count ?? 4)).map((x) => x.s);
}

export function checkServices(cfg: ServicesConfig) {
  if (cfg?.sections === undefined) return;
  if (!Array.isArray(cfg.sections)) throw new Error("sections must be a list");
  for (const s of cfg.sections) {
    if (!s?.name) throw new Error("Each section needs a name");
    for (const x of s.services ?? []) if (!(typeof x === "string" ? x : x?.name)) throw new Error(`Each service in ${s.name} needs a name`);
  }
}
