import type { NoticeStrip } from "../keys/notice";
import { blitCopy, createSurface, strideOf, type Surface16 } from "../render/surface";
import type { Item } from "./model";
import {
  BELKA_W,
  ITEM_CX,
  ITEM_CY,
  SLOT_W,
  STRIP_DY,
  STRIP_H,
  STRIP_W,
  STRIP_X,
  inside,
  OPTIONS_BOX,
  type BarOverlay,
  type TopBarImages,
} from "./topbar";

/** Pressed OPTGR / arrows: panel already shows released; align −1,+3 then press +1,+1 (2026-11-10). */
const PRESSED_ALIGN = { dx: -1, dy: 3 };
const PRESS = { dx: 1, dy: 1 };
const at = (x: number, y: number) => ({
  x: x + PRESSED_ALIGN.dx + PRESS.dx,
  y: y + PRESSED_ALIGN.dy + PRESS.dy,
});
export const OPTIONS_LIT = at(0xc, 0x13);
export const LEFT_PRESSED = at(0x96, 10);
export const RIGHT_PRESSED = at(0x251, 10);

/** The item centred on (cx, cy) of the strip, clipped to it. */
export function drawBarItem(dst: Surface16, item: Item, cx: number, cy: number): void {
  const { width: w, height: h } = item.image;
  const x0 = cx - (w >> 1);
  const y0 = cy - (h >> 1);
  const ss = strideOf(item.image);
  for (let sy = 0; sy < h; sy++) {
    const py = y0 + sy;
    if (py < 0 || py >= dst.height) continue;
    for (let sx = 0; sx < w; sx++) {
      const px = x0 + sx;
      if (px < 0 || px >= dst.width) continue;
      const v = item.image.pixels[sy * ss + sx];
      if (v) dst.pixels[py * dst.width + px] = v;
    }
  }
}

/** `BELKA.BM` repeated with the region's items at strip positions. */
export function stripImage(
  images: TopBarImages,
  offset: number,
  positions: number,
  first: number,
  slots: (Item | null)[],
): Surface16 {
  const out = createSurface(STRIP_W, STRIP_H);
  const belka = images.strip;
  for (let dx = 0; dx < STRIP_W;) {
    const src = (((dx - offset) % BELKA_W) + BELKA_W) % BELKA_W;
    const w = Math.min(STRIP_W - dx, belka.width - src);
    blitCopy(belka, src, 0, w, Math.min(belka.height, STRIP_H), out, dx, 0);
    dx += w;
  }
  for (let i = 0; i < positions; i++) {
    const item = slots[first + i];
    if (!item) continue;
    const cx = i * SLOT_W + ITEM_CX + offset;
    if (cx < -64 || cx > STRIP_W + 64) continue;
    drawBarItem(out, item, cx, ITEM_CY);
  }
  return out;
}

export function barOverlays(args: {
  images: TopBarImages;
  y: number;
  optionsDown: boolean;
  mouseX: number;
  mouseY: number;
  scrollDir: number;
  strip: Surface16;
  notice: BarOverlay | null;
}): BarOverlay[] {
  const { images: im, y } = args;
  const lit = args.optionsDown && inside(OPTIONS_BOX, args.mouseX, args.mouseY);
  const out: BarOverlay[] = [{ x: 0, y, image: im.panel }];
  if (lit) out.push({ x: OPTIONS_LIT.x, y: OPTIONS_LIT.y, image: im.options });
  if (args.scrollDir > 0) out.push({ x: LEFT_PRESSED.x, y: LEFT_PRESSED.y, image: im.left });
  if (args.scrollDir < 0) out.push({ x: RIGHT_PRESSED.x, y: RIGHT_PRESSED.y, image: im.right });
  out.push({ x: STRIP_X, y: y + STRIP_DY, image: args.strip });
  if (args.notice) out.push(args.notice);
  return out;
}

/** `RAMKA.BM` under the pointer while an item is held and `active` is true. */
export function barFrameOverlay(
  images: TopBarImages,
  held: boolean,
  x: number,
  y: number,
  active: boolean,
): BarOverlay | null {
  if (!held || !active) return null;
  return { x: x - 0x18, y: y - 0x14, image: images.frame };
}

/** Open-bar overlays including the item-name notice; empty while the bar is closed. */
export function topBarSceneOverlays(
  closed: boolean,
  notice: NoticeStrip,
  scene: Surface16,
  scrollX: number,
  args: {
    images: TopBarImages;
    y: number;
    optionsDown: boolean;
    mouseX: number;
    mouseY: number;
    scrollDir: number;
    strip: Surface16;
  },
): BarOverlay[] {
  if (closed) return [];
  const pic = notice.picture(scene, scrollX);
  return barOverlays({
    ...args,
    notice: pic ? { x: notice.x(scrollX) - scrollX, y: notice.y, image: pic } : null,
  });
}
