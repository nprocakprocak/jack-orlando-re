// Finger-drag scroll helpers for the coat and the top bar. No game files.
import { describe, expect, it } from "vitest";
import { TOUCH_TAP_PX } from "./touch-tap";
import {
  beginTouchScroll,
  snapSlotOffset,
  stepBarFingerScroll,
  takeTouchScrollStep,
  trackTouchScrollY,
} from "./touch-scroll";

describe("touch-scroll", () => {
  it("coat: finger up by one cell steps down; a short move stays a tap", () => {
    const drag = beginTouchScroll(100, 200);
    trackTouchScrollY(drag, 100, 200 - (TOUCH_TAP_PX - 1));
    expect(drag.scrolling).toBe(false);
    expect(takeTouchScrollStep(drag, 52)).toBe(0);
    trackTouchScrollY(drag, 100, 200 - TOUCH_TAP_PX - 52);
    expect(drag.scrolling).toBe(true);
    expect(takeTouchScrollStep(drag, 52)).toBe(1);
    expect(takeTouchScrollStep(drag, 52)).toBe(0);
  });

  it("bar: content follows the finger and snaps to a slot on release", () => {
    const start = stepBarFingerScroll(null, 0, { x: 200, y: 20, down: true, pressed: true }, true, false, 44, -400);
    expect(start.drag).not.toBeNull();
    const mid = stepBarFingerScroll(
      start.drag,
      0,
      { x: 200 - TOUCH_TAP_PX - 30, y: 20, down: true, pressed: false },
      true,
      false,
      44,
      -400,
    );
    expect(mid.scrolled).toBe(true);
    expect(mid.offset).toBeLessThan(0);
    const end = stepBarFingerScroll(
      mid.drag,
      mid.offset,
      { x: 200 - TOUCH_TAP_PX - 30, y: 20, down: false, pressed: false },
      true,
      false,
      44,
      -400,
    );
    expect(end.drag).toBeNull();
    expect(end.offset).toBe(snapSlotOffset(mid.offset, 44, -400));
  });
});
