/** Finger travel that cancels a touchscreen inventory tap (no item pick). */
export const TOUCH_TAP_PX = 10;

export interface TouchTap {
  x: number;
  y: number;
  slot: number;
}

export function armTouchTap(x: number, y: number, slot: number): TouchTap {
  return { x, y, slot };
}

/** True when the finger moved far enough to cancel the pending tap. */
export function touchTapMoved(tap: TouchTap, x: number, y: number): boolean {
  return Math.hypot(x - tap.x, y - tap.y) >= TOUCH_TAP_PX;
}

/**
 * Slot to activate on release, or null when the stroke was a drag or left the slot.
 * Clears nothing; the caller drops its `TouchTap` after calling.
 */
export function resolveTouchTap(tap: TouchTap, x: number, y: number, slot: number): number | null {
  if (touchTapMoved(tap, x, y) || slot !== tap.slot) return null;
  return tap.slot;
}
