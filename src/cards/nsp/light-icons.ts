import { svg } from "lit";

// Line icons for light fittings, on Home Assistant's 24 px grid at the weight of its outline icons (1.6 px, round ends).
// `body` is the fitting; `rays` is the light it gives, drawn in when it turns on.

export type NspFitting = "bulb" | "downlight" | "spot" | "pendant" | "strip" | "pole" | "tape" | "lantern" | "path" | "bloom" | "gem" | "chandelier" | "fairy" | "string";

export const LIGHT_ICONS: Record<NspFitting, { label: string; body: string; rays: string }> = {
  bulb: { label: "Bulb", body: "M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.3 1.1 2.2h5c0-.9.4-1.6 1.1-2.2A6 6 0 0 0 12 3z", rays: "M10 10l2 2 2-2M12 12v3" },
  downlight: { label: "Downlight", body: "M3 6h18M7 6v1.5a5 5 0 0 0 10 0V6", rays: "M12 15.5v4M7.8 14.5l-2 3.4M16.2 14.5l2 3.4" },
  spot: { label: "Spotlight", body: "M4 3h8M8 3v3.5M10.6 5.4l5.2 6.1-5.2 3.7-4.1-6.9z", rays: "M14.4 15.8l1.8 2.8M11.8 17l.9 3M16.9 13.9l2.7 1.6" },
  pendant: { label: "Pendant", body: "M12 2v7M5 16a7 7 0 0 1 14 0zM10.5 16a1.5 1.5 0 0 0 3 0", rays: "M12 19.5v2.5M8 19l-1.2 2M16 19l1.2 2" },
  strip: { label: "LED bar", body: "M4 10.5h16a1.5 1.5 0 0 1 0 3H4a1.5 1.5 0 0 1 0-3z", rays: "M6 16.5v2M12 16.5v2.5M18 16.5v2M6 7.5v-2M12 7.5V5M18 7.5v-2" },
  pole: { label: "LED pole (floor bar)", body: "M12 3a1.5 1.5 0 0 1 1.5 1.5v11a1.5 1.5 0 0 1-3 0v-11A1.5 1.5 0 0 1 12 3zM12 17v4M8.5 21h7", rays: "M7.5 6.5H6M7.5 10H5.5M7.5 13.5H6M16.5 6.5H18M16.5 10h2M16.5 13.5H18" },
  tape: { label: "LED tape", body: "M3 15c3-4 6-4 9 0s6 4 9 0", rays: "M6.5 9.5L6 8M12 9V7.5M17.5 9.5L18 8" },
  lantern: { label: "Wall lantern", body: "M3.5 4v9M3.5 7h5M9.5 5.5h5L16 8H8zM8.6 8h6.8l-.8 9H9.4zM9.4 17h5.2", rays: "M12 10.5v4" },
  path: { label: "Path light", body: "M7 9h10l-2-3.5H9zM10.5 12h3v8h-3zM6 21h12", rays: "M10 10.6h4M6 11.5l-1.5 1M18 11.5l1.5 1" },
  bloom: { label: "Table lamp", body: "M8.5 3.5h7L18.5 12h-13zM12 12v7M8.5 20.5h7", rays: "M8 14.5l-1.5 1.5M16 14.5l1.5 1.5" },
  gem: { label: "Gem bulb", body: "M12 2v5M10.5 7h3v2h-3zM12 9l5 5-5 7.5L7 14zM7 14h10", rays: "M10 14l2 4.5 2-4.5" },
  chandelier: { label: "Chandelier", body: "M12 2v6M4 11c0 3.5 16 3.5 16 0M4 11V9M20 11V9M12 8v5.6M8 13.4V10M16 13.4V10", rays: "M4 7V6M8 8V7M12 6V5M16 8V7M20 7V6" },
  fairy: { label: "Fairy lights", body: "M2 6c5 7 15 7 20 0M7 9.6a1.2 1.2 0 1 1-2.4 0 1.2 1.2 0 1 1 2.4 0M13.2 11.2a1.2 1.2 0 1 1-2.4 0 1.2 1.2 0 1 1 2.4 0M19.4 9.6a1.2 1.2 0 1 1-2.4 0 1.2 1.2 0 1 1 2.4 0", rays: "M5.8 6.6V5.4M12 8.2V7M18.2 6.6V5.4" },
  string: { label: "Festoon", body: "M2 5c5 4 15 4 20 0M7 7.3V9M12 8v1.7M17 7.3V9M7 9a1.8 1.8 0 0 1 1.8 1.8v.6a1.8 1.8 0 0 1-3.6 0v-.6A1.8 1.8 0 0 1 7 9zM12 9.7a1.8 1.8 0 0 1 1.8 1.8v.6a1.8 1.8 0 0 1-3.6 0v-.6a1.8 1.8 0 0 1 1.8-1.8zM17 9a1.8 1.8 0 0 1 1.8 1.8v.6a1.8 1.8 0 0 1-3.6 0v-.6A1.8 1.8 0 0 1 17 9z", rays: "M7 15.5V17M12 16.2v1.5M17 15.5V17" },
};

export const FITTING_NAMES = Object.keys(LIGHT_ICONS) as NspFitting[];

/** The names the other light cards use for the same fittings. */
const ALIASES: Record<string, NspFitting> = { bar: "pole", spotlight: "spot", lamp: "bloom", none: "bulb" };

export const fittingOf = (name?: string): NspFitting => {
  const n = (name ?? "").toLowerCase();
  return n in LIGHT_ICONS ? (n as NspFitting) : ALIASES[n] ?? "bulb";
};

/** The icon as an <svg>: its colour is the element's `color`; the rays hide with `.ray` at a dash offset of 1. */
export const lightIcon = (f: NspFitting, size: number) => {
  const i = LIGHT_ICONS[f];
  return svg`<svg width=${size} height=${size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d=${i.body}></path><path class="ray" d=${i.rays} pathLength="1" stroke-width="1.4"></path></svg>`;
};
