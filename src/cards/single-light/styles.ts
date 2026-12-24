import { css } from "lit";
import { shadowStyles, themeStyles } from "../../shared/bloom";
import { fittingStyles } from "./fitting";

export const styles = [themeStyles, shadowStyles, fittingStyles, css`
  ha-card {
    border: 0; background: transparent; user-select: none; -webkit-user-select: none;
    /* Daylight contrast: controls sit on near-solid surface and lift off the glow with a soft shadow. */
    --well: color-mix(in srgb, var(--surface) 86%, transparent);
    --raise: 0 1px 2px rgba(30,24,40,.12), 0 4px 14px -3px rgba(30,24,40,.16);
  }
  ha-card.dark { --well: color-mix(in srgb, var(--ink) 11%, color-mix(in srgb, var(--surface) 60%, transparent)); --raise: 0 1px 2px rgba(0,0,0,.5), 0 4px 14px -3px rgba(0,0,0,.45); }
  /* The glow: an ellipse in the light's colour from the picture or icon, bigger with brightness. */
  @keyframes glow-in { from { --bw: 0; --bh: 0; } }
  .bg { position: absolute; inset: 0;
    transition: --bw .9s cubic-bezier(.22,.7,.2,1), --bh .9s cubic-bezier(.22,.7,.2,1), --c0 .6s ease;
    animation: glow-in 2s cubic-bezier(.22,.7,.2,1) backwards;
    background: radial-gradient(ellipse calc(var(--bw) * 1%) calc(var(--bh) * 1%) at var(--bx) var(--by), color-mix(in srgb, var(--c0) 78%, var(--surface)) 0%, color-mix(in srgb, var(--c0) 34%, var(--surface)) 40%, transparent 75%), var(--surface); }
  .dark .bg { background: radial-gradient(ellipse calc(var(--bw) * 1%) calc(var(--bh) * 1%) at var(--bx) var(--by), color-mix(in srgb, var(--c0) 46%, var(--surface)) 0%, color-mix(in srgb, var(--c0) 18%, var(--surface)) 40%, transparent 75%), var(--surface); }
  /* Grain with light and dark specks, so it shows on a pale daylight glow as well as at night. */
  .grain { position: absolute; inset: 0; pointer-events: none; mix-blend-mode: overlay; opacity: .5;
    background-image: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.8' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='1.4 0 0 0 -.2 1.4 0 0 0 -.2 1.4 0 0 0 -.2 0 0 0 0 .55'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>"); }
  .inner { gap: 10px; padding: 14px 16px 16px; }
  .spacer { flex: 1; min-height: 0; }
  button { border: 0; padding: 0; background: none; font-size: inherit; line-height: inherit; cursor: pointer; -webkit-tap-highlight-color: transparent; }
  button:focus-visible, [role="slider"]:focus-visible, .mini:focus-visible { outline: var(--halo-focus, 0px) solid var(--action); outline-offset: 2px; }
  ha-icon { --mdc-icon-size: 16px; display: inline-flex; }
  svg.ln { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }

  /* Brightness: one long pill that fills with the light. */
  .track { position: relative; flex: none; height: 44px; border-radius: 14px; background: var(--well); box-shadow: var(--raise); overflow: hidden; cursor: pointer; touch-action: none; }
  .track .fill { position: absolute; inset: 0 auto 0 0; background: linear-gradient(90deg, color-mix(in srgb, var(--glow) 50%, var(--surface)), var(--glow)); }
  .off .track .fill { background: color-mix(in srgb, var(--ink) 12%, transparent); }
  .track .grip { position: absolute; top: 11px; bottom: 11px; width: 4px; margin-left: -12px; border-radius: 2px; background: color-mix(in srgb, var(--ink) 55%, transparent); }
  .on .track .grip { background: color-mix(in srgb, #1b1400 55%, transparent); }
  .track .ti { position: absolute; top: 50%; transform: translateY(-50%); display: flex; color: var(--ink-2); pointer-events: none; }
  .track .ti.l { left: 12px; } .track .ti.r { right: 12px; }
  .track.drag .fill, .track.drag .grip { transition: none; }

  /* Whites and colours: two round buttons that swap the track for that row of swatches; pressed in while open. */
  .menu { flex: none; display: flex; gap: 8px; }
  .mb { width: 36px; height: 36px; border-radius: 50%; display: grid; place-items: center; background: var(--well); box-shadow: var(--raise); transition: transform .12s, box-shadow .3s, background .3s; }
  .mb:active { transform: scale(.94); }
  .mb i { width: 20px; height: 20px; border-radius: 50%; box-shadow: 0 0 0 1.5px var(--surface), 0 1px 3px rgba(0,0,0,.25); }
  .mb.w i { background: linear-gradient(135deg, rgb(255,146,39), rgb(255,206,160) 70%, #fff); }
  .mb.c i { background: conic-gradient(#f5474b, #f57a2e, #f5d547, #4fd06e, #4790f5, #9847f5, #f547b8, #f5474b); }
  .mb[aria-expanded="true"] { background: color-mix(in srgb, var(--ink) 8%, var(--surface)); box-shadow: inset 0 1.5px 3px rgba(0,0,0,.28), inset 0 -1px 0 rgba(255,255,255,.6); }
  .dark .mb[aria-expanded="true"] { box-shadow: inset 0 1.5px 3px rgba(0,0,0,.7), inset 0 -1px 0 rgba(255,255,255,.06); }

  /* The swatch row, in the track's place and on the same pill, so the card behind looks the same whichever is showing: back, then the swatches.
     A surface rim and a shadow keep pale whites visible. */
  .strip { flex: none; height: 40px; box-sizing: border-box; display: flex; align-items: center; gap: 10px; min-width: 0; padding: 0 10px 0 6px; border-radius: 14px; background: var(--well); box-shadow: var(--raise); }
  .back { flex: none; width: 28px; height: 28px; border-radius: 50%; display: grid; place-items: center; color: var(--ink-2); }
  .back:active { background: var(--sunken); }
  .back svg.ln { width: 14px; height: 14px; stroke-width: 2.2; }
  .sw { flex: 1; min-width: 0; display: flex; align-items: center; justify-content: space-between; gap: 4px; }
  .sw.w { justify-content: flex-start; gap: 16px; }
  .sw button { flex: 0 1 26px; min-width: 20px; aspect-ratio: 1; border-radius: 50%; border: 2px solid var(--surface); box-sizing: border-box; background: var(--c); box-shadow: 0 1px 3px rgba(0,0,0,.22); position: relative; transition: transform .12s; }
  .sw button:active { transform: scale(.92); }
  .sw button[aria-pressed="true"]::after { content: ""; position: absolute; inset: -4px; border-radius: 50%; border: 1.5px solid var(--ink); }

  /* The bar, 12 x 2: picture or icon, name and status, the two buttons; brightness or a swatch row under. */
  .compact { padding: 10px 12px 12px; gap: 8px; justify-content: space-between; }
  .compact.solo { justify-content: center; }
  .crow { display: flex; align-items: center; gap: 10px; min-width: 0; }
  .on .cico { background: var(--glow); color: #1b1400; box-shadow: 0 0 12px 1px color-mix(in srgb, var(--glow) 70%, transparent); }
  .cico { width: 36px; height: 36px; border-radius: 50%; flex: none; display: grid; place-items: center; background: var(--well); box-shadow: var(--raise); color: var(--ink-2); transition: background .3s, box-shadow .3s; }
  .cico ha-icon { --mdc-icon-size: 18px; } .cico svg.ln { width: 18px; height: 18px; }
  .thumb { width: 44px; height: 40px; flex: none; display: grid; place-items: center; }
  .thumb .fx { --fh: 40px; }
  .thumb .fx.downlight { --fh: 32px; }
  .ctx { flex: 1; min-width: 0; }
  .ctx .nm { font-size: 14px; line-height: 18px; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .ctx .st { font-size: 12px; line-height: 16px; color: var(--ink-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .compact .track { height: 40px; }

  .tog { flex: none; border-radius: 12px; }
  /* Mini, 6 x 2: the icon (or the fitting) and the name. Sliding sideways dims; a thin bar shows while it does. */
  .mini { padding: 12px 14px; justify-content: space-between; gap: 6px; cursor: pointer; touch-action: pan-y; }
  .mini .cico { width: 40px; height: 40px; }
  .mini .cico ha-icon { --mdc-icon-size: 20px; } .mini .cico svg.ln { width: 20px; height: 20px; }
  .mini .thumb { width: 48px; height: 44px; justify-items: start; }
  .mini .thumb .fx { --fh: 44px; }
  .mini .thumb .fx.downlight { --fh: 34px; }
  .mini .nm { font-size: 14px; line-height: 18px; font-weight: 500; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  .off .mini .nm { color: var(--ink-2); }
  .mini .lvl { position: absolute; left: 0; right: 0; bottom: 0; height: 4px; background: color-mix(in srgb, var(--ink) 10%, transparent); }
  .mini .lvl i { position: absolute; inset: 0 auto 0 0; background: var(--glow); }
  .na { opacity: .55; }

  @media (prefers-reduced-motion: reduce) { .bg { animation: none; transition: none; } .cico, .sw button, .mb { transition: none; } }
`];
