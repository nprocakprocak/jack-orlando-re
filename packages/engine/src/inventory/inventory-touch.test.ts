import { describe, expect, it } from "vitest";
import type { Font, Glyph } from "../formats/fnt";
import { createSurface, type Surface16 } from "../render/surface";
import {
  CELL_CX,
  CELL_CY,
  CELL_H,
  CELL_W,
  CoatScreen,
  Inventory,
  encodeText,
  type CoatAssets,
  type CoatExit,
  type CoatHost,
} from "./index";
import { TOUCH_TAP_PX } from "./touch-tap";

const img = (w = 8, h = 8, v = 0x1234): Surface16 => {
  const s = createSurface(w, h);
  s.pixels.fill(v);
  return s;
};
const glyph = (code: number): Glyph => ({
  code,
  offset: 0,
  width: 3,
  height: 5,
  pixels: new Uint8Array(15).fill(2),
});
const font: Font = { glyphs: Array.from({ length: 256 }, (_, i) => glyph(i)), dataEnd: 0 };
const bg = (v: number): Surface16 => {
  const s = createSurface(640, 480);
  s.pixels.fill(v);
  return s;
};
const images = (v: number) => ({
  background: bg(v),
  up: img(40, 40, 0x1111),
  down: img(40, 40, 0x2222),
  opt: img(152, 72, 0x3333),
  upPressed: img(40, 40, 0x7fff),
  downPressed: img(40, 40, 0x7fff),
  optPressed: img(152, 72, 0x7fff),
});
const assets: CoatAssets = { civilian: images(0x0841), uniform: images(0x1082), font };
const cellXY = (col: number, row: number): [number, number] => [CELL_CX + col * CELL_W, CELL_CY + row * CELL_H];

function make() {
  const inv = new Inventory();
  const exits: CoatExit[] = [];
  const host: CoatHost = {
    startMacro: () => false,
    itemName: (f) => (f === "A.BM" ? encodeText("ALFA") : null),
    onExit: (e) => exits.push(e),
  };
  const screen = new CoatScreen(inv, assets, host);
  screen.touchscreen = true;
  return { inv, screen, exits };
}

describe("CoatScreen touchscreen", () => {
  it("pulls on tap-release and ignores a drag", () => {
    const { inv, screen } = make();
    inv.add("A.BM", img());
    screen.open(false);
    const [x, y] = cellXY(0, 0);
    screen.pointerDown(x, y, 0);
    screen.pointerMove(x + TOUCH_TAP_PX, y);
    screen.pointerUp(x + TOUCH_TAP_PX, y);
    expect(inv.held).toBeNull();
    screen.pointerDown(x, y, 0);
    screen.pointerUp(x, y);
    expect(inv.held?.name).toBe("A.BM");
    expect(screen.cursorMode).toBe(5);
  });

  it("still closes on an away click at Jack's side", () => {
    const { screen, exits } = make();
    screen.open(false);
    screen.pointerDown(0xf1, 200, 0);
    expect(screen.isOpen).toBe(false);
    expect(exits).toEqual([{ kind: "close" }]);
  });

  it("places a held item on press (Ok / virtual cursor click)", () => {
    const { inv, screen } = make();
    inv.take("A.BM", img());
    screen.open(false);
    expect(screen.cursorMode).toBe(5);
    screen.pointerDown(...cellXY(1, 1), 0);
    expect(inv.held).toBeNull();
    expect(screen.cursorMode).toBe(4);
  });

  it("a vertical finger drag scrolls one row (finger up = later rows)", () => {
    const { inv, screen } = make();
    screen.open(false);
    expect(inv.scrollRow).toBe(0);
    const [x, y] = cellXY(0, 2);
    screen.pointerDown(x, y, 0);
    screen.pointerMove(x, y - TOUCH_TAP_PX);
    screen.pointerMove(x, y - TOUCH_TAP_PX - CELL_H);
    expect(screen.anim).not.toBeNull();
    for (let i = 0; i < 10; i++) screen.tick();
    expect(inv.scrollRow).toBe(1);
    expect(inv.held).toBeNull();
  });

  it("after a tap pick, the next press combines without an extra release", () => {
    const started: string[] = [];
    const inv = new Inventory();
    const exits: CoatExit[] = [];
    const host: CoatHost = {
      startMacro: (name) => {
        started.push(name);
        return name === "A.BM-B.BM";
      },
      itemName: () => null,
      onExit: (e) => exits.push(e),
    };
    const screen = new CoatScreen(inv, assets, host);
    screen.touchscreen = true;
    inv.add("A.BM", img());
    inv.add("B.BM", img());
    screen.open(false);
    const [ax, ay] = cellXY(0, 0);
    const [bx, by] = cellXY(1, 0);
    screen.pointerDown(ax, ay, 0);
    screen.pointerUp(ax, ay);
    expect(inv.held?.name).toBe("A.BM");
    // First press on the other item must start the macro (no second click).
    screen.pointerDown(bx, by, 0);
    expect(started).toEqual(["A.BM-B.BM"]);
    expect(exits).toEqual([{ kind: "macro", name: "A.BM-B.BM" }]);
    expect(inv.held).toBeNull();
  });
});
