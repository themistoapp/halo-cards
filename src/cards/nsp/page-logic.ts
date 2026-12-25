import { clock, fmtDate } from "../../shared/format";
import type { HassEntity, HomeAssistant } from "../../shared/types";
import { headerItemView, type NspHeaderItem, type NspHeaderItemView } from "./logic";

export interface NspStatus extends NspHeaderItem {
  /** Leave it out while the state is one of these, separated by commas: "0, off". */
  hide_when?: string | number | boolean | (string | number | boolean)[];
  /** Amber while the state is one of these. */
  warn_when?: string | number | boolean | (string | number | boolean)[];
  warn_above?: number;
  warn_below?: number;
}
export interface NspPageHeaderConfig { type: string; name?: string; statuses?: (string | NspStatus)[] }
export interface StatusView extends NspHeaderItemView { tone: "" | "warn" | "good" }

export const statusesOf = (cfg: Partial<NspPageHeaderConfig>): NspStatus[] => (Array.isArray(cfg.statuses) ? cfg.statuses : []).map((x) => (typeof x === "string" ? { entity: x } : x)).filter((x) => x && typeof x === "object");

/** Unquoted, YAML turns on and off into true and false. */
const words = (v: NspStatus["hide_when"]) => (Array.isArray(v) ? v : typeof v === "string" ? v.split(",") : v === undefined || v === null ? [] : [v]).map((x) => (x === true ? "on" : x === false ? "off" : String(x).trim().toLowerCase())).filter(Boolean);
const matches = (v: NspStatus["hide_when"], state: string) => {
  const n = Number(state);
  return words(v).some((w) => w === state.toLowerCase() || (state.trim() !== "" && Number.isFinite(n) && Number(w) === n));
};

/** What asks for attention without being told to. */
const OPENS = ["door", "garage_door", "window", "opening", "lock", "problem", "moisture", "smoke", "gas", "carbon_monoxide", "safety", "tamper"];
function byDefault(s: HassEntity | undefined, x: NspStatus): StatusView["tone"] {
  if (!s || x.attribute) return "";
  const domain = s.entity_id.split(".")[0];
  if (domain === "lock") return s.state === "locked" ? "good" : ["unlocked", "open", "jammed"].includes(s.state) ? "warn" : "";
  return domain === "binary_sensor" && s.state === "on" && OPENS.includes(s.attributes.device_class) ? "warn" : "";
}

/** The statuses to show, in order. One that needs you is amber; a locked lock is green. */
export function statusViews(hass: HomeAssistant, cfg: NspPageHeaderConfig, now = Date.now()): StatusView[] {
  return statusesOf(cfg).filter((x) => x.entity).flatMap((x) => {
    const s = hass.states[x.entity], state = String((x.attribute ? s?.attributes[x.attribute] : s?.state) ?? "unavailable"), n = state.trim() === "" ? NaN : Number(state);
    if (matches(x.hide_when, state)) return [];
    const v = headerItemView(hass, x, now), own = x.warn_when !== undefined || x.warn_above !== undefined || x.warn_below !== undefined;
    const warn = own ? matches(x.warn_when, state) || (x.warn_above !== undefined && n > x.warn_above) || (x.warn_below !== undefined && n < x.warn_below) : v.low;
    const usual = byDefault(s, x), tone = warn ? "warn" : own && usual === "warn" ? "" : usual;
    return [{ ...v, text: v.text.replace(/ ?°[CF]$/, "°"), tone }];
  });
}

/** "19:51 · Friday 25 December", in the user's own language and clock; "19:51 · Fri 25 Dec" on a narrow card. */
export const dateLine = (now: number, short = false) => `${clock(now)} · ${fmtDate(now, { weekday: short ? "short" : "long", day: "numeric", month: short ? "short" : "long" }).replace(",", "")}`;

/** Which statuses fit in the room beside the title, as "1" or "0" each: ones that need you first, then in order. One that needs you always shows, even if the title is cut short for it. */
export function fitting(all: { width: number; first: boolean }[], room: number, gap: number): string {
  const out = all.map(() => "0");
  let used = -gap;
  for (const i of [...all.keys()].sort((a, b) => Number(all[b].first) - Number(all[a].first) || a - b)) {
    if (used + gap + all[i].width > room && !(used < 0 && all[i].first)) break;
    out[i] = "1"; used += gap + all[i].width;
  }
  return out.join("");
}
