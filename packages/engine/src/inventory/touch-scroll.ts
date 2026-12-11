// Touchscreen finger-drag scrolling for the coat (vertical) and the top bar (horizontal).
import { TOUCH_TAP_PX } from "./touch-tap";

/** One finger stroke that may become a scroll after leaving the tap radius. */
export interface TouchScroll {
  originX: number;
  originY: number;
  lastX: number;
  lastY: number;
  /** Signed travel along the scroll axis (coat: Y, bar: unused — bar uses live dx). */
  acc: number;
  scrolling: boolean;
}

export function beginTouchScroll(x: number, y: number): TouchScroll {
  return { originX: x, originY: y, lastX: x, lastY: y, acc: 0, scrolling: false };
}

function crossedTap(drag: TouchScroll, x: number, y: number): boolean {
  return Math.hypot(x - drag.originX, y - drag.originY) >= TOUCH_TAP_PX;
}

/**
 * Coat: accumulate vertical travel. Finger up (negative dy) scrolls down (positive step).
 * Call `takeTouchScrollStep` to consume whole row steps.
 */
export function trackTouchScrollY(drag: TouchScroll, x: number, y: number): void {
  const dy = y - drag.lastY;
  drag.lastX = x;
  drag.lastY = y;
  if (!drag.scrolling) {
    if (!crossedTap(drag, x, y)) return;
    drag.scrolling = true;
  }
  drag.acc += dy;
}

/**
 * Top bar: pixel delta to add to `offset` once the stroke is a scroll (content follows the finger).
 * Returns 0 while still inside the tap radius.
 */
export function trackTouchScrollX(drag: TouchScroll, x: number, y: number): number {
  const dx = x - drag.lastX;
  drag.lastX = x;
  drag.lastY = y;
  if (!drag.scrolling) {
    if (!crossedTap(drag, x, y)) return 0;
    drag.scrolling = true;
  }
  return dx;
}

/** One row/slot step from accumulated travel, or 0. +1 = down arrow / later slots. */
export function takeTouchScrollStep(drag: TouchScroll, stepPx: number): 1 | -1 | 0 {
  if (drag.acc <= -stepPx) {
    drag.acc += stepPx;
    return 1;
  }
  if (drag.acc >= stepPx) {
    drag.acc -= stepPx;
    return -1;
  }
  return 0;
}

/** Snap a strip offset onto a slot boundary inside `[min, 0]`. */
export function snapSlotOffset(offset: number, slotW: number, min: number): number {
  return Math.max(min, Math.min(0, Math.round(offset / slotW) * slotW));
}

/** Result of one top-bar finger-scroll frame. `scrolled` means the stroke moved the strip. */
export interface BarFingerResult {
  drag: TouchScroll | null;
  offset: number;
  scrolled: boolean;
}

/**
 * Top bar finger scroll for one frame. `inStrip` is the press hit-test; content follows the finger,
 * then snaps to a slot on release.
 */
export function stepBarFingerScroll(
  drag: TouchScroll | null,
  offset: number,
  input: { x: number; y: number; down: boolean; pressed: boolean },
  inStrip: boolean,
  held: boolean,
  slotW: number,
  minOffset: number,
): BarFingerResult {
  const { x, y } = input;
  let next = drag;
  if (input.pressed && inStrip && !held) next = beginTouchScroll(x, y);
  if (next && input.down) {
    const dx = trackTouchScrollX(next, x, y);
    if (!next.scrolling) return { drag: next, offset, scrolled: false };
    return {
      drag: next,
      offset: Math.max(minOffset, Math.min(0, offset + dx)),
      scrolled: true,
    };
  }
  if (!next) return { drag: null, offset, scrolled: false };
  const snapped = next.scrolling ? snapSlotOffset(offset, slotW, minOffset) : offset;
  return { drag: null, offset: snapped, scrolled: next.scrolling };
}
