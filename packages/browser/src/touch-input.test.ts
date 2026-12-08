import { describe, expect, it } from "vitest";
import type { PlayInput } from "jack-orlando-re/play";
import { TouchInput, TOUCH_DRAG_PX } from "./touch-input";

function input(): PlayInput {
  return { x: 0, y: 0, pressed: false, down: false, inWindow: false };
}

describe("TouchInput", () => {
  it("centres when entering a verb tool from none, keeps position when switching verbs", () => {
    const t = new TouchInput();
    t.setTool("look");
    expect(t.x).toBe(320);
    expect(t.y).toBe(240);
    t.pointerDown(100, 100);
    t.pointerMove(100 + TOUCH_DRAG_PX, 100);
    t.pointerUp();
    const x = t.x;
    t.setTool("take");
    expect(t.x).toBe(x);
    t.setTool("none");
    t.setTool("hit");
    expect(t.x).toBe(320);
  });

  it("drag moves the virtual cursor by finger delta; release does not press", () => {
    const t = new TouchInput();
    t.setTool("look");
    t.pointerDown(200, 200);
    t.pointerMove(200 + 40, 200 + 10);
    t.pointerUp();
    expect(t.x).toBe(360);
    expect(t.y).toBe(250);
    const i = input();
    t.apply(i, {
      modal: false,
      fingerX: 400,
      fingerY: 400,
      pointerDownEdge: false,
      pointerHeld: false,
    });
    expect(i.pressed).toBe(false);
    expect(i.x).toBe(360);
    expect(i.y).toBe(250);
  });

  it("confirm latches a press at the virtual cursor until the host clears it", () => {
    const t = new TouchInput();
    t.setTool("look");
    t.x = 100;
    t.y = 150;
    t.confirm();
    const i = input();
    t.apply(i, {
      modal: false,
      fingerX: 0,
      fingerY: 0,
      pointerDownEdge: false,
      pointerHeld: false,
    });
    expect(i.pressed).toBe(true);
    expect(i.x).toBe(100);
    expect(i.y).toBe(150);
    // A non-confirm sync must not wipe the latch (frame() may sync before game.frame).
    t.apply(i, {
      modal: false,
      fingerX: 0,
      fingerY: 0,
      pointerDownEdge: false,
      pointerHeld: false,
    });
    expect(i.pressed).toBe(true);
    i.pressed = false;
    t.apply(i, {
      modal: false,
      fingerX: 0,
      fingerY: 0,
      pointerDownEdge: false,
      pointerHeld: false,
    });
    expect(i.pressed).toBe(false);
  });

  it("confirm still latches a press while the host is modal (talk skip)", () => {
    const t = new TouchInput();
    t.setTool("look");
    t.x = 100;
    t.y = 150;
    t.confirm();
    const i = input();
    t.apply(i, {
      modal: true,
      fingerX: 40,
      fingerY: 50,
      pointerDownEdge: false,
      pointerHeld: false,
    });
    expect(i.pressed).toBe(true);
    expect(i.x).toBe(40);
    expect(i.y).toBe(50);
  });

  it("keeps a latched press across a non-edge sync so the game frame can see it", () => {
    const t = new TouchInput();
    const i = input();
    t.apply(i, {
      modal: true,
      fingerX: 10,
      fingerY: 20,
      pointerDownEdge: true,
      pointerHeld: true,
    });
    expect(i.pressed).toBe(true);
    t.apply(i, {
      modal: true,
      fingerX: 10,
      fingerY: 20,
      pointerDownEdge: false,
      pointerHeld: true,
    });
    expect(i.pressed).toBe(true);
    expect(i.down).toBe(true);
  });

  it("pointer mode uses the finger and accepts a down edge as a click", () => {
    const t = new TouchInput();
    const i = input();
    t.apply(i, {
      modal: false,
      fingerX: 50,
      fingerY: 60,
      pointerDownEdge: true,
      pointerHeld: true,
    });
    expect(i.x).toBe(50);
    expect(i.y).toBe(60);
    expect(i.pressed).toBe(true);
    expect(i.down).toBe(true);
  });

  it("item cursor centres on first enable", () => {
    const t = new TouchInput();
    t.setTool("coat");
    t.setItemCursor(true);
    expect(t.virtualActive).toBe(true);
    expect(t.x).toBe(320);
    t.x = 10;
    t.setItemCursor(true);
    expect(t.x).toBe(10);
    t.setItemCursor(false);
    t.setItemCursor(true);
    expect(t.x).toBe(320);
  });
});
