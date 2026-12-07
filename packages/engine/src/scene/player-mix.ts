// SETPOSITIONEMIX (Script_ExecStep case 0xa3, code 0xa4): demo slideshow morph.

import type { Image16 } from "../formats/bm";
import { SCALE_KEEP } from "../render";
import { blend565 } from "../render/rgb565";
import { moveObjectQuad } from "./objquad";
import type { ScenePlayerState } from "./player-state";

/** Background rectangle at (x, y, w, h); empty cells stay 0 (FUN_00474d50 priority 0). */
function captureBackdrop(bg: Image16, x: number, y: number, w: number, h: number): Uint16Array {
  const out = new Uint16Array(w * h);
  for (let r = 0; r < h; r++) {
    const sy = y + r;
    if (sy < 0 || sy >= bg.height) continue;
    for (let c = Math.max(0, -x); c < w && x + c < bg.width; c++)
      out[r * w + c] = bg.pixels[sy * bg.width + x + c];
  }
  return out;
}

/**
 * SETPOSITIONEMIX src level x y dst: store src's position, blend src's picture over the
 * background at (x, y) with `blend565` level `n`, and show the result as dst's sprite
 * (demo SC008B). Src's own sprite is not redrawn.
 */
export function setPositionEMix(
  this: ScenePlayerState,
  srcName: string,
  level: number,
  x: number,
  y: number,
  dstName: string,
): boolean {
  const src = this.objectByName.get(srcName);
  const dst = this.objectByName.get(dstName);
  if (!src || !dst) return false;
  src.x = x;
  src.y = y;
  moveObjectQuad(this.world.objects, src.z, x, y);
  const srcImg = src.frameFile ? this.image("phk", src.frameFile) : src.base;
  const w = srcImg.width;
  const h = srcImg.height;
  const under = captureBackdrop(this.backdrop, x, y, w, h);
  const n = level < 0 ? 0 : level > 31 ? 31 : level | 0;
  const pixels = new Uint16Array(w * h);
  for (let i = 0; i < pixels.length; i++) {
    const s = srcImg.pixels[i] ?? 0;
    pixels[i] = s !== 0 ? blend565(under[i]!, s, n) : under[i]!;
  }
  const out: Image16 = { width: w, height: h, kind: "rgb565", pixels };
  dst.x = x;
  dst.y = y;
  moveObjectQuad(this.world.objects, dst.z, x, y);
  this.renderer.set(dst.id, x, y, out, SCALE_KEEP);
  dst.visible = true;
  return true;
}
