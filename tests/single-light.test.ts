import { describe, expect, it, vi } from "vitest";
import "../src/index";
import { cleanSingleLight } from "../src/cards/single-light/editor";
import {
  COLOURS, WHITES, capsOf, coloursFor, headline, hsRgb, isSelected, kelvinRgb, pickLayout, readLight, rgbHs, status, swatchService, whitesFor,
} from "../src/cards/single-light/logic";
import { ent, hassOf } from "./helpers";

const warm = ent("light.pendant", "on", { friendly_name: "Pendant", supported_color_modes: ["color_temp", "hs"], color_mode: "color_temp", color_temp_kelvin: 2700, rgb_color: [255, 167, 87], brightness: 204, min_color_temp_kelvin: 2200, max_color_temp_kelvin: 6500 });
const rose = ent("light.shelf", "on", { supported_color_modes: ["hs"], color_mode: "hs", hs_color: [335, 71], rgb_color: [245, 71, 144], brightness: 255 });
const purple = ent("light.lamp", "on", { supported_color_modes: ["rgb"], color_mode: "rgb", rgb_color: [152, 71, 245], brightness: 128 });
const tunable = ent("light.desk", "on", { supported_color_modes: ["color_temp"], color_mode: "color_temp", color_temp_kelvin: 4000, brightness: 255, min_color_temp_kelvin: 2700, max_color_temp_kelvin: 6500 });
const dimmer = ent("light.hall", "on", { supported_color_modes: ["brightness"], color_mode: "brightness", brightness: 128 });
const plain = ent("light.porch", "on", { supported_color_modes: ["onoff"] });
const cfg = (entity: string, more = {}) => ({ type: "custom:halo-single-light-card", entity, ...more });

describe("single light: reading the light", () => {
  it("knows what each light can do", () => {
    expect(capsOf(warm)).toMatchObject({ dimmable: true, temp: true, colour: true, kMin: 2200, kMax: 6500 });
    expect(capsOf(dimmer)).toMatchObject({ dimmable: true, temp: false, colour: false });
    expect(capsOf(plain)).toMatchObject({ dimmable: false, temp: false, colour: false });
  });
  it("names what the light is doing in the swatches' words", () => {
    expect(headline(readLight(warm, cfg("light.pendant")))).toBe("Warm");
    expect(headline(readLight(tunable, cfg("light.desk")))).toBe("Neutral");
    expect(headline(readLight(purple, cfg("light.lamp")))).toBe("Purple");
    expect(headline(readLight(rose, cfg("light.shelf")))).toBe("Pink");
    expect(headline(readLight(dimmer, cfg("light.hall")))).toBe("On");
    expect(headline(readLight(ent("light.x", "off", { supported_color_modes: ["hs"] }), cfg("light.x")))).toBe("Off");
    expect(headline(readLight(ent("light.x", "unavailable"), cfg("light.x")))).toBe("Unavailable");
  });
  it("adds the brightness to the status line when the light dims", () => {
    expect(status(readLight(warm, cfg("x")), true)).toBe("Warm · 80%");
    expect(status(readLight(plain, cfg("x")), false)).toBe("On");
    expect(status(readLight(ent("light.x", "off", { supported_color_modes: ["hs"] }), cfg("x")), true)).toBe("Off");
  });
  it("falls back to hue names, and White for pale colours", () => {
    const green = ent("light.g", "on", { supported_color_modes: ["rgb"], color_mode: "rgb", rgb_color: [40, 220, 60] });
    expect(headline(readLight(green, cfg("light.g")))).toBe("Green");
    const pale = ent("light.p", "on", { supported_color_modes: ["rgb"], color_mode: "rgb", rgb_color: [250, 245, 240] });
    expect(headline(readLight(pale, cfg("light.p")))).toBe("White");
  });
  it("glows warm white when the light reports no colour, or the colour you give", () => {
    expect(readLight(dimmer, cfg("light.hall")).glow).toEqual([255, 227, 189]);
    expect(readLight(plain, cfg("light.porch", { colour: "#d0e4ff" })).glow).toEqual([208, 228, 255]);
    expect(readLight(dimmer, cfg("light.hall")).pct).toBe(50);
  });
});

describe("single light: swatches", () => {
  it("three whites and seven colours, fixed", () => {
    expect(WHITES.map((w) => [w.name, w.kelvin])).toEqual([["Warmest", 2200], ["Warm", 2700], ["Neutral", 4000]]);
    expect(COLOURS.map((c) => c.name)).toEqual(["Red", "Orange", "Yellow", "Green", "Blue", "Purple", "Pink"]);
  });
  it("offers whites and colours only where the light can do them", () => {
    expect([whitesFor(capsOf(warm)), coloursFor(capsOf(warm))].map((l) => l.length)).toEqual([3, 7]);
    expect([whitesFor(capsOf(tunable)), coloursFor(capsOf(tunable))].map((l) => l.length)).toEqual([3, 0]);
    expect([whitesFor(capsOf(rose)), coloursFor(capsOf(rose))].map((l) => l.length)).toEqual([3, 7]);
    expect([whitesFor(capsOf(dimmer)), coloursFor(capsOf(dimmer))].map((l) => l.length)).toEqual([0, 0]);
  });
  it("sends whites as colour temperature, kept in the light's range, or as a colour if it has none", () => {
    expect(swatchService(WHITES[0], capsOf(tunable))).toEqual({ color_temp_kelvin: 2700 });
    expect(swatchService(WHITES[1], capsOf(rose))).toEqual({ rgb_color: kelvinRgb(2700) });
    expect(swatchService(COLOURS[5], capsOf(rose))).toEqual({ rgb_color: [152, 71, 245] });
  });
  it("marks the swatch the light is on", () => {
    expect(WHITES.filter((p) => isSelected(p, readLight(warm, cfg("x")))).map((p) => p.name)).toEqual(["Warm"]);
    expect(COLOURS.filter((p) => isSelected(p, readLight(purple, cfg("x")))).map((p) => p.name)).toEqual(["Purple"]);
    expect([...WHITES, ...COLOURS].filter((p) => isSelected(p, readLight(rose, cfg("x"))))).toEqual([]);
  });
  it("colour maths round-trips", () => {
    const [h, s] = rgbHs(hsRgb(205, 0.7));
    expect(h).toBeCloseTo(205, 0);
    expect(s).toBeCloseTo(0.7, 1);
  });
});

describe("single light: layout and editor", () => {
  it("picks mini when narrow, else the bar; an old full layout becomes the bar", () => {
    expect(pickLayout(cfg("x"), 174)).toBe("mini");
    expect(pickLayout(cfg("x"), 378)).toBe("compact");
    expect(pickLayout(cfg("x"), 0)).toBe("compact");
    expect(pickLayout(cfg("x", { layout: "full" }), 378)).toBe("compact");
    expect(pickLayout(cfg("x", { layout: "mini" }), 378)).toBe("mini");
  });
  it("the editor drops defaults, old presets and the old full layout", () => {
    expect(cleanSingleLight({ type: "t", entity: "light.a", fitting: "none", layout: "auto", shadow: true, name: "", icon: undefined })).toEqual({ type: "t", entity: "light.a" });
    expect(cleanSingleLight({ type: "t", entity: "light.a", fitting: "pendant", icon: "mdi:ceiling-light" })).toEqual({ type: "t", entity: "light.a", fitting: "pendant", icon: "mdi:ceiling-light" });
    expect(cleanSingleLight({ type: "t", entity: "light.a", layout: "full", presets: [{ kelvin: 3000 }] })).toEqual({ type: "t", entity: "light.a" });
    expect(cleanSingleLight({ type: "t", entity: "light.a", layout: "mini" })).toEqual({ type: "t", entity: "light.a", layout: "mini" });
  });
});

describe("single light: card", () => {
  const mount = async (config: Record<string, unknown>, w = 378, list = [warm, rose, tunable, dimmer, plain]) => {
    const card = document.createElement("halo-single-light-card") as any;
    card.setConfig(config);
    const hass = hassOf(list) as any;
    hass.callService = vi.fn();
    card.hass = hass;
    document.body.append(card);
    card._w = w;
    await card.updateComplete;
    return { card, hass, root: card.shadowRoot as ShadowRoot };
  };
  const click = async (m: { card: any; root: ShadowRoot }, sel: string, i = 0) => { (m.root.querySelectorAll(sel)[i] as HTMLElement).click(); await m.card.updateComplete; };

  it("bar: name, status, the two buttons and the brightness track", async () => {
    const m = await mount(cfg("light.pendant", { fitting: "path" }));
    expect(m.root.querySelector(".nm")!.textContent).toBe("Pendant");
    expect(m.root.querySelector(".st")!.textContent).toBe("Warm · 80%");
    expect([...m.root.querySelectorAll(".mb")].map((b) => b.getAttribute("aria-label"))).toEqual(["Whites", "Colours"]);
    expect(m.root.querySelector(".track")).not.toBeNull();
    expect(m.root.querySelector(".strip")).toBeNull();
    expect(m.root.querySelector(".thumb .fx.path")).not.toBeNull();
    m.card.remove();
  });
  it("a button swaps the track for its swatches; again, or back, puts the track back", async () => {
    const m = await mount(cfg("light.pendant"));
    await click(m, ".mb.w");
    expect(m.root.querySelector(".track")).toBeNull();
    expect(m.root.querySelectorAll(".sw button")).toHaveLength(3);
    expect(m.root.querySelector(".mb.w")!.getAttribute("aria-expanded")).toBe("true");
    expect(m.root.querySelector('.sw button[aria-pressed="true"]')!.getAttribute("aria-label")).toBe("Warm");
    await click(m, ".mb.c");
    expect([...m.root.querySelectorAll(".sw button")].map((b) => b.getAttribute("aria-label"))).toEqual(["Red", "Orange", "Yellow", "Green", "Blue", "Purple", "Pink"]);
    await click(m, ".mb.c");
    expect(m.root.querySelector(".track")).not.toBeNull();
    await click(m, ".mb.c");
    await click(m, ".back");
    expect(m.root.querySelector(".track")).not.toBeNull();
    m.card.remove();
  });
  it("a swatch sets the light and puts the track back", async () => {
    const m = await mount(cfg("light.pendant"));
    await click(m, ".mb.w");
    await click(m, ".sw button", 2);
    expect(m.hass.callService).toHaveBeenCalledWith("light", "turn_on", { entity_id: "light.pendant", color_temp_kelvin: 4000 });
    expect(m.root.querySelector(".track")).not.toBeNull();
    await click(m, ".mb.c");
    await click(m, ".sw button", 0);
    expect(m.hass.callService).toHaveBeenLastCalledWith("light", "turn_on", { entity_id: "light.pendant", rgb_color: [245, 71, 75] });
    m.card.remove();
  });
  it("only offers what the light can do", async () => {
    let m = await mount(cfg("light.desk"));
    expect([...m.root.querySelectorAll(".mb")].map((b) => b.getAttribute("aria-label"))).toEqual(["Whites"]);
    m.card.remove();
    m = await mount(cfg("light.hall"));
    expect(m.root.querySelector(".mb")).toBeNull();
    expect(m.root.querySelector(".track")).not.toBeNull();
    m.card.remove();
    m = await mount(cfg("light.porch"));
    expect(m.root.querySelector(".mb")).toBeNull();
    expect(m.root.querySelector(".track")).toBeNull();
    expect(m.root.querySelector(".compact.solo")).not.toBeNull();
    m.card.remove();
  });
  it("tapping the picture or icon toggles the light", async () => {
    const m = await mount(cfg("light.pendant"));
    const tog = m.root.querySelector(".tog") as HTMLElement;
    tog.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, composed: true, button: 0 }));
    tog.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, composed: true, button: 0 }));
    expect(m.hass.callService).toHaveBeenCalledWith("light", "toggle", { entity_id: "light.pendant" });
    m.card.remove();
  });
  it("lights every bulb or shade of the fitting", async () => {
    let m = await mount(cfg("light.pendant", { fitting: "chandelier" }));
    expect(m.root.querySelectorAll(".thumb .fx.chandelier .lit")).toHaveLength(5);
    m.card.remove();
    m = await mount(cfg("light.pendant", { fitting: "fairy" }));
    expect(m.root.querySelectorAll(".thumb .fx.fairy .lit")).toHaveLength(13);
    m.card.remove();
  });
  it("mini: just the picture or icon and the name, no buttons", async () => {
    const m = await mount(cfg("light.pendant", { icon: "mdi:ceiling-light" }), 185);
    expect((m.root.querySelector("ha-icon") as any).icon).toBe("mdi:ceiling-light");
    expect(m.root.querySelector(".mini .nm")!.textContent).toBe("Pendant");
    expect(m.root.querySelector(".mb, .sw, .track")).toBeNull();
    m.card.remove();
  });
  it("is two rows tall: 12 wide, or 6 for the mini", () => {
    const sized = (layout?: string) => { const c = document.createElement("halo-single-light-card") as any; c.setConfig(cfg("light.pendant", layout ? { layout } : {})); return c.getGridOptions(); };
    expect(sized("mini")).toMatchObject({ columns: 6, rows: 2, max_rows: 2 });
    expect(sized("compact")).toMatchObject({ columns: 12, rows: 2, max_rows: 2 });
    expect(sized("full")).toMatchObject({ columns: 12, rows: 2 });
    expect(sized()).toMatchObject({ columns: 12, rows: 2 });
  });
});
