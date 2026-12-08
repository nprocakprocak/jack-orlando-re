import { describe, expect, it } from "vitest";
import { TOUCH_TAP_PX, armTouchTap, resolveTouchTap, touchTapMoved } from "./touch-tap";

describe("touch-tap", () => {
  it("arms a tap and resolves when the finger stays on the slot", () => {
    const tap = armTouchTap(100, 200, 3);
    expect(resolveTouchTap(tap, 100, 200, 3)).toBe(3);
    expect(resolveTouchTap(tap, 100 + TOUCH_TAP_PX - 1, 200, 3)).toBe(3);
  });

  it("cancels when the finger moves too far or leaves the slot", () => {
    const tap = armTouchTap(100, 200, 3);
    expect(touchTapMoved(tap, 100 + TOUCH_TAP_PX, 200)).toBe(true);
    expect(resolveTouchTap(tap, 100 + TOUCH_TAP_PX, 200, 3)).toBeNull();
    expect(resolveTouchTap(tap, 100, 200, 4)).toBeNull();
  });
});
