import type { ActionConfig } from "../../shared/actions";
import type { HassEntity, HomeAssistant } from "../../shared/types";
import { lasted } from "../services/logic";

// Reads the HomeLab integration's Tailwind source (github.com/themistoapp/ha-halo-homelab).

export interface NspTailwindConfig {
  type: string;
  name?: string;
  /** The Tailwind server's device, for homes with more than one (default: the first found). */
  device?: string;
  /** Boards to show, by name and in this order (default: all, those online first). */
  boards?: string[];
  /** The server's version and running time along the bottom (default on). */
  server?: boolean;
  tap_action?: ActionConfig;
}
export interface BoardView { id: string; name: string; entity: string; online: boolean; cards?: number; text: string; tone: "" | "bad" | "quiet"; bars?: number; dbm?: number; /** What the panel is showing, as a picture. */ picture?: string }
export interface TailwindView { found: boolean; answering: boolean; online?: number; total?: number; boards: BoardView[]; version?: string; running?: string }

type Keys = Record<string, string>;
export interface TailwindIndex { hub?: Keys; boards: { id: string; name: string; keys: Keys }[] }
type Device = { name?: string; name_by_user?: string | null; via_device_id?: string | null };

/** The chosen server's entities and each of its boards', by translation key. */
export function tailwindIndex(hass: HomeAssistant, device?: string): TailwindIndex {
  const byDevice = new Map<string, Keys>();
  for (const [id, e] of Object.entries((hass.entities ?? {}) as Record<string, { platform?: string; device_id?: string; translation_key?: string }>)) {
    if (e.platform !== "homelab" || !e.device_id || !e.translation_key) continue;
    const keys = byDevice.get(e.device_id) ?? {};
    keys[e.translation_key] = id;
    byDevice.set(e.device_id, keys);
  }
  const devices = (hass.devices ?? {}) as Record<string, Device>;
  const hubs = [...byDevice].filter(([, k]) => k.boards_online).map(([id]) => id);
  const hub = device ? hubs.find((id) => id === device) : hubs.find((id) => [...byDevice.keys()].some((b) => devices[b]?.via_device_id === id)) ?? hubs[0];
  if (!hub) return { boards: [] };
  const boards = [...byDevice].filter(([id, k]) => k.online && devices[id]?.via_device_id === hub)
    .map(([id, keys]) => ({ id, keys, name: devices[id]?.name_by_user || (devices[id]?.name ?? keys.online).replace(/^Tailwind /, "") }));
  return { hub: byDevice.get(hub), boards };
}

export const watchedBy = (ix: TailwindIndex) => [ix.hub, ...ix.boards.map((b) => b.keys)].flatMap((k) => Object.values(k ?? {}));

const live = (s?: HassEntity) => (s && !["unavailable", "unknown", ""].includes(s.state) ? s : undefined);
/** The state is when the picture last changed, so adding it gets the new one. */
const pictureOf = (s?: HassEntity) => { const base = s?.attributes.entity_picture as string | undefined; return base && `${base}${base.includes("?") ? "&" : "?"}_ts=${encodeURIComponent(s!.state)}`; };
const HOURS: Record<string, number> = { s: 1 / 3600, min: 1 / 60, h: 1, d: 24, w: 168 };

/** Four bars from -60 dBm, one below -75. */
export const wifiBars = (dbm: number) => (dbm >= -60 ? 4 : dbm >= -67 ? 3 : dbm >= -75 ? 2 : 1);

export function tailwindView(hass: HomeAssistant, cfg: NspTailwindConfig, ix: TailwindIndex, now: number): TailwindView {
  const at = (k: Keys | undefined, key: string) => live(hass.states[k?.[key] ?? ""]);
  const num = (k: Keys | undefined, key: string) => { const n = parseFloat(at(k, key)?.state ?? ""); return Number.isFinite(n) ? n : undefined; };
  const since = (k: Keys | undefined, key: string) => { const t = Date.parse(at(k, key)?.state ?? ""); return isNaN(t) ? undefined : lasted(Math.max(0, now - t)); };
  const want = (cfg.boards ?? []).map((b) => String(b).trim().toLowerCase()).filter(Boolean);
  const boards = ix.boards.filter((b) => at(b.keys, "online")).map(({ id, name, keys }): BoardView => {
    const online = at(keys, "online")!.state === "on", up = at(keys, "uptime"), hours = num(keys, "uptime"), seen = since(keys, "last_seen");
    const firmware = at(keys, "firmware")?.state.replace(/^tailwind-(fw-)?/, "");
    const running = online && hours !== undefined ? lasted(hours * (HOURS[up?.attributes.unit_of_measurement ?? "h"] ?? 1) * 3_600_000) : undefined;
    const dbm = online ? num(keys, "wifi_signal") : undefined;
    return {
      id, name, online, entity: keys.online, picture: online ? pictureOf(at(keys, "preview")) : undefined, cards: online ? num(keys, "cards") : undefined, dbm, bars: dbm === undefined ? undefined : wifiBars(dbm),
      text: online ? [firmware && `Firmware ${firmware}`, running && `up ${running}`].filter(Boolean).join(" · ") || "Online" : seen ? `Offline, last seen ${seen} ago` : "Never connected",
      tone: online ? "" : seen ? "bad" : "quiet",
    };
  });
  const place = (b: BoardView) => want.indexOf(b.name.toLowerCase());
  const shown = want.length ? boards.filter((b) => place(b) >= 0).sort((a, b) => place(a) - place(b)) : boards.sort((a, b) => Number(b.online) - Number(a.online) || a.name.localeCompare(b.name));
  return {
    found: !!ix.hub, answering: !!at(ix.hub, "boards_online"), online: num(ix.hub, "boards_online"), total: num(ix.hub, "boards_total"), boards: shown,
    version: at(ix.hub, "version")?.state, running: since(ix.hub, "started"),
  };
}

// 3 x 5 digits, a row to each number, for the little LED panel shown when there is no picture.
const DIGITS = [[7, 5, 5, 5, 7], [2, 6, 2, 2, 7], [7, 1, 7, 4, 7], [7, 1, 3, 1, 7], [5, 5, 7, 1, 1], [7, 4, 7, 1, 7], [7, 4, 7, 5, 7], [7, 1, 1, 2, 2], [7, 5, 7, 5, 7], [7, 5, 7, 1, 7]];
export const PANEL = 9;
/** Which of the panel's 9 x 9 LEDs are lit to show a number up to 99. */
export function panelLit(n?: number): Set<number> {
  const lit = new Set<number>();
  if (n === undefined) return lit;
  const digits = [...String(Math.min(99, Math.max(0, Math.round(n))))].map(Number), left = digits.length === 1 ? 3 : 1;
  digits.forEach((d, i) => DIGITS[d].forEach((row, y) => { for (let x = 0; x < 3; x++) if (row & (4 >> x)) lit.add((y + 2) * PANEL + left + i * 4 + x); }));
  return lit;
}
