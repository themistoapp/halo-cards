import { css, html, svg } from "lit";

// Line icons for light fittings, on Home Assistant's 24 px grid, kept inside its 2 px margin. Two weights: `body`, the outline,
// at 1.6 px and `detail` (inner lines: facets, cords, arms, lenses) at 1 px. `glows` is where the light really comes out:
// ellipses [x, y, rx, ry, turn in degrees] in the same units, drawn behind the icon in the light's colour while it is on.

export type NspFitting =
  | "bulb" | "downlight" | "spot" | "pendant" | "cylinder" | "hudson" | "chandelier" | "lantern" | "path"
  | "bloom" | "stick" | "strip" | "strip_v" | "gem" | "fairy" | "string";

type Glow = [x: number, y: number, rx: number, ry: number, turn?: number];
export interface LightIconDef { label: string; body: string; detail?: string; glows: Glow[] }

const ring = (x: number, y: number, rx: number, ry = rx) => `M${x - rx} ${y}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0`;
/** A drop-shaped bulb hanging from (x, y). */
const drop = (x: number, y: number) => `M${x} ${y}c1 1.1 1.5 1.8 1.5 2.6a1.5 1.5 0 0 1-3 0c0-.8.5-1.5 1.5-2.6z`;
/** Fairy lights: drops along the wire M3 6 Q12 15 21 6, at a quarter, half and three quarters of the way. */
const FAIRY = [0.25, 0.5, 0.75].map((t) => [3 + 18 * t, 6 + 18 * t * (1 - t)]);

export const LIGHT_ICONS: Record<NspFitting, LightIconDef> = {
  bulb: { label: "Bulb", body: "M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.3 1.1 2.2h5c0-.9.4-1.6 1.1-2.2A6 6 0 0 0 12 3z",
    detail: "M10 10l2 2 2-2M12 12v3", glows: [[12, 9.5, 7, 7]] },
  downlight: { label: "Downlight", body: ring(12, 12, 8, 3.5), detail: ring(12, 11.4, 5, 1.8), glows: [[12, 11.6, 6, 2.6], [12, 12, 10, 5]] },
  spot: { label: "Spotlight", body: "M10.6 5.4l5.2 6.1-5.2 3.7-4.1-6.9z", detail: "M4 3h8M8 3v3.5", glows: [[16, 16, 5.5, 3.5, -36]] },
  pendant: { label: "Pendant", body: "M5 16a7 7 0 0 1 14 0zM10.5 16a1.5 1.5 0 0 0 3 0", detail: "M12 2v7", glows: [[12, 19.5, 7, 3.5]] },
  cylinder: { label: "Cylinder pendant", body: `M9.75 8h4.5M9.75 8v12.5M14.25 8v12.5${ring(12, 20.5, 2.25, 0.9)}`, detail: "M12 2v6", glows: [[12, 23, 5, 4]] },
  hudson: { label: "Chandelier (Hudson)", body: "M2.75 9.5h4.5v4h-4.5zM16.75 9.5h4.5v4h-4.5z", detail: "M10 4h4M12 4v15.5M5 17h14M5 17v-3.5M19 17v-3.5",
    glows: [[5, 11.5, 3.6, 5], [19, 11.5, 3.6, 5]] },
  chandelier: { label: "Chandelier (candles)", body: "M4 11c0 3.5 16 3.5 16 0", detail: "M12 2v11.6M4 11V9M20 11V9M8 13.4V10M16 13.4V10",
    glows: [[4, 8, 2.5, 3], [8, 9, 2.5, 3], [16, 9, 2.5, 3], [20, 8, 2.5, 3]] },
  lantern: { label: "Wall lantern", body: "M9.5 5.5h5L16 8H8zM8.6 8h6.8l-.8 9H9.4zM9.4 17h5.2", detail: "M3.5 4v9M3.5 7h5", glows: [[12, 12.5, 4, 5]] },
  path: { label: "Path light (wall/step)", body: ring(12, 12, 8), detail: "M4.47 14.7h15.06", glows: [[12, 19, 7, 4.5]] },
  bloom: { label: "Hue Bloom", body: "M7 6L21 14A8.06 8.06 0 0 1 7 6zM8.6 18.4h3.6l1.6 2.1H7z", glows: [[16, 6.5, 8, 4.5, 30]] },
  stick: { label: "Floor light bar (stick)", body: `M12 2.5a1 1 0 0 1 1 1v16.1h-2V3.5a1 1 0 0 1 1-1z${ring(12, 20.4, 3, 0.9)}`, glows: [[12, 11, 3.4, 10]] },
  strip: { label: "LED strip (horizontal)", body: "M3 12h18", glows: [[12, 14.5, 10.5, 4]] },
  strip_v: { label: "LED strip (vertical)", body: "M12 3v18", glows: [[12, 12, 4, 10.5]] },
  gem: { label: "Gem bulb (Nanoleaf)", body: "M10.5 3h3v3.5h-3zM10.5 6.5L7 11.5l5 9.5 5-9.5-3.5-5z", detail: "M7 11.5h10M12 6.5V21", glows: [[12, 13.5, 6, 8.5]] },
  fairy: { label: "Fairy lights", body: FAIRY.map(([x, y]) => drop(x, y)).join(""), detail: "M3 6Q12 15 21 6", glows: FAIRY.map(([x, y]): Glow => [x, y + 3, 3, 3]) },
  string: { label: "Festoon", body: "M7 9a1.8 1.8 0 0 1 1.8 1.8v.6a1.8 1.8 0 0 1-3.6 0v-.6A1.8 1.8 0 0 1 7 9zM12 9.7a1.8 1.8 0 0 1 1.8 1.8v.6a1.8 1.8 0 0 1-3.6 0v-.6a1.8 1.8 0 0 1 1.8-1.8zM17 9a1.8 1.8 0 0 1 1.8 1.8v.6a1.8 1.8 0 0 1-3.6 0v-.6A1.8 1.8 0 0 1 17 9z",
    detail: "M2 5c5 4 15 4 20 0M7 7.3V9M12 8v1.7M17 7.3V9", glows: [[7, 11, 3.2, 3.2], [12, 11.8, 3.2, 3.2], [17, 11, 3.2, 3.2]] },
};

export const FITTING_NAMES = Object.keys(LIGHT_ICONS) as NspFitting[];

/** Older names, and the names the other light cards use for the same fittings. */
const ALIASES: Record<string, NspFitting> = {
  bar: "stick", pole: "stick", tape: "strip", led_bar: "strip", spotlight: "spot", lamp: "bloom", table_lamp: "bloom", tube: "cylinder", none: "bulb",
};

export const fittingOf = (name?: string): NspFitting => {
  const n = (name ?? "").toLowerCase();
  return n in LIGHT_ICONS ? (n as NspFitting) : ALIASES[n] ?? "bulb";
};

/** How far a glow spreads past the ellipse it is drawn in: the gradient fades to nothing at its edge. */
const SPREAD = 1.3;

/** The icon at `size` px: lines in the element's `color`, glows in `--glow` that show with `.lit` at the strength `--gl` (0–1). */
export const lightIcon = (f: NspFitting, size: number) => {
  const i = LIGHT_ICONS[f], k = size / 24;
  return html`<span class="lic" style="width:${size}px;height:${size}px">${i.glows.map(([x, y, rx, ry, turn = 0]) => {
    rx *= SPREAD; ry *= SPREAD;
    return html`<i class="glo" style="left:${((x - rx) * k).toFixed(1)}px;top:${((y - ry) * k).toFixed(1)}px;width:${(2 * rx * k).toFixed(1)}px;height:${(2 * ry * k).toFixed(1)}px${turn ? `;transform:rotate(${turn}deg)` : ""}"></i>`;
  })}${
    svg`<svg width=${size} height=${size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d=${i.body}></path>${i.detail ? svg`<path d=${i.detail} stroke-width="1"></path>` : null}</svg>`}</span>`;
};

/** How strong the glow is (for `--gl`) at a brightness of 0–100%: from a faint .45 to .85 at full. */
export const glowStrength = (pct: number) => (0.45 + 0.4 * Math.min(Math.max(pct, 0), 100) / 100).toFixed(2);

/** Styles for lightIcon: the glows fade in over 0.4 s and scale with brightness. */
export const LIGHT_ICON_CSS = css`
  .lic { position: relative; display: block; flex: none; }
  .lic svg { position: relative; display: block; }
  .glo { position: absolute; border-radius: 50%; pointer-events: none; opacity: 0; transition: opacity .4s ease-out;
    background: radial-gradient(closest-side, var(--glow), rgb(0 0 0 / 0)); }
  .lit .glo { opacity: var(--gl, .78); }
  @media (prefers-reduced-motion: reduce) { .glo { transition: none; } }
`;
