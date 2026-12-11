// Coat screen picture: background, grid items, pressed sprites, name strip.
import type { NoticeStrip } from "../keys/notice";
import type { Surface16 } from "../render/surface";
import { blitCopy, blitKeyed } from "../render/surface";
import {
  CELL_CX,
  CELL_CY,
  CELL_H,
  CELL_W,
  COLS,
  DOWN_ARROW,
  OPT,
  ROWS,
  SHADOW_DX,
  SHADOW_DY,
  UP_ARROW,
  slotOfCell,
} from "./layout";
import type { Inventory, Item } from "./model";
import { clippedKeyed, clippedShadow } from "./screen-blit";

export const SCROLL_FRAMES = 8;
/** Pixel offset of the scroll animation per frame (`t = 0, 7, 49`), the last frame lands on a full row. */
export const SCROLL_OFFSETS = [0, 7, 14, 21, 28, 35, 42, 49];

export interface ScrollAnim {
  dir: 1 | -1;
  frame: number;
}

function drawItem(dst: Surface16, bg: Surface16, item: Item, cx: number, cy: number): void {
  const { width: w, height: h } = item.image;
  const x = cx - (w >> 1);
  const y = cy - (h >> 1);
  // shadow = background under the opaque pixels at half brightness (`Item_BuildShadowImage` ; factor 0.5 is a hypothesis)
  clippedShadow(dst, bg, item.image, x + SHADOW_DX, y + SHADOW_DY);
  clippedKeyed(dst, item.image, x, y);
}

/** Whole screen without the cursor: background, grid items (with the scroll animation), pressed sprites, name strip. */
export function drawCoatScreen(
  dst: Surface16,
  args: {
    bg: Surface16;
    images: {
      upPressed: Surface16;
      downPressed: Surface16;
      optPressed: Surface16;
    };
    inv: Inventory;
    viewRow: number;
    anim: ScrollAnim | null;
    pressed: "up" | "down" | "opt" | null;
    notice: NoticeStrip;
  },
): void {
  const { bg, images: im, inv, viewRow, anim, pressed, notice } = args;
  blitCopy(bg, 0, 0, 640, 480, dst, 0, 0);
  const shift = anim ? SCROLL_OFFSETS[Math.min(anim.frame, SCROLL_FRAMES - 1)] * anim.dir : 0;
  const first = anim ? -1 : 0;
  const last = anim ? ROWS : ROWS - 1;
  for (let row = first; row <= last; row++) {
    for (let col = 0; col < COLS; col++) {
      const slot = slotOfCell(col, row, viewRow);
      const item = slot >= 0 && slot < inv.slots.length ? inv.slots[slot] : null;
      if (!item) continue;
      drawItem(dst, bg, item, CELL_CX + col * CELL_W, CELL_CY + row * CELL_H - shift);
    }
  }
  if (pressed === "up")
    blitKeyed(im.upPressed, 0, 0, im.upPressed.width, im.upPressed.height, dst, UP_ARROW.x, UP_ARROW.y);
  if (pressed === "down")
    blitKeyed(im.downPressed, 0, 0, im.downPressed.width, im.downPressed.height, dst, DOWN_ARROW.x, DOWN_ARROW.y);
  if (pressed === "opt") blitKeyed(im.optPressed, 0, 0, im.optPressed.width, im.optPressed.height, dst, OPT.x, OPT.y);
  const pic = notice.picture(dst, 0);
  if (pic) blitCopy(pic, 0, 0, pic.width, pic.height, dst, notice.x(0), notice.y);
}
