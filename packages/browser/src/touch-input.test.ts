import { describe, expect, it } from "vitest";
import type { PlayInput } from "jack-orlando-re/play";
import {
  TouchInput,
  TOUCH_DRAG_PX,
  inventoryOccupiedAt,
  touchTapClosesInventory,
  touchTapCombinesInventory,
  touchTapConfirmsOk,
} from "./touch-input";

function input(): PlayInput {
  return { x: 0, y: 0, pressed: false, down: false, inWindow: false };
}

describe("touchTapClosesInventory", () => {
  it("is true only with inventory open and an item already held, away from another item", () => {
    expect(touchTapClosesInventory({ coatOpen: true, held: true })).toBe(true);
    expect(touchTapClosesInventory({ coatOpen: true, held: true }, false)).toBe(true);
    expect(touchTapClosesInventory({ coatOpen: true, held: true }, true)).toBe(false);
    expect(touchTapClosesInventory({ coatOpen: true, held: false })).toBe(false);
    expect(touchTapClosesInventory({ coatOpen: false, held: true })).toBe(false);
    expect(touchTapClosesInventory(null)).toBe(false);
  });
});

describe("touchTapCombinesInventory", () => {
  it("is true only with inventory open, held item, and cursor over an occupied slot", () => {
    expect(touchTapCombinesInventory({ coatOpen: true, held: true }, true)).toBe(true);
    expect(touchTapCombinesInventory({ coatOpen: true, held: true }, false)).toBe(false);
    expect(touchTapCombinesInventory({ coatOpen: true, held: false }, true)).toBe(false);
    expect(touchTapCombinesInventory(null, true)).toBe(false);
  });
});

describe("inventoryOccupiedAt", () => {
  it("reports an occupied coat or bar slot under the point", () => {
    const slots = [null, { name: "B.BM" }, null];
    const coat = { isOpen: true, slotAt: (x: number, y: number) => (x === 10 && y === 20 ? 1 : -1) };
    const bar = { isOpen: false, slotAt: () => -1 };
    expect(inventoryOccupiedAt({ inventory: { slots }, coat, bar }, 10, 20)).toBe(true);
    expect(inventoryOccupiedAt({ inventory: { slots }, coat, bar }, 0, 0)).toBe(false);
    expect(
      inventoryOccupiedAt(
        {
          inventory: { slots },
          coat: { isOpen: false, slotAt: () => -1 },
          bar: { isOpen: true, slotAt: () => 1 },
        },
        1,
        1,
      ),
    ).toBe(true);
    expect(inventoryOccupiedAt(null, 10, 20)).toBe(false);
  });
});

describe("touchTapConfirmsOk", () => {
  it("is true only when Ok is usable and the virtual drag layer is live", () => {
    expect(touchTapConfirmsOk({ usable: true }, true)).toBe(true);
    expect(touchTapConfirmsOk({ usable: false }, true)).toBe(false);
    expect(touchTapConfirmsOk({ usable: true }, false)).toBe(false);
    expect(touchTapConfirmsOk(null, true)).toBe(false);
  });
});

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

  it("confirm latches a press at the virtual cursor while the host is modal (talk skip)", () => {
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
    // Finger coords must not move the verb / item cursor during a spoken line.
    expect(i.x).toBe(100);
    expect(i.y).toBe(150);
  });

  it("held item cursor stays put while modal even if the finger is elsewhere", () => {
    const t = new TouchInput();
    t.setItemCursor(true);
    t.x = 220;
    t.y = 180;
    const i = input();
    t.apply(i, {
      modal: true,
      fingerX: 600,
      fingerY: 450,
      pointerDownEdge: false,
      pointerHeld: false,
    });
    expect(i.x).toBe(220);
    expect(i.y).toBe(180);
  });

  it("suspendVirtual lets a finger tap click without clearing the verb tool", () => {
    const t = new TouchInput();
    t.setTool("look");
    t.x = 100;
    t.y = 150;
    t.suspendVirtual = true;
    expect(t.virtualActive).toBe(true);
    expect(t.dragOverlay).toBe(false);
    const i = input();
    t.apply(i, {
      modal: false,
      fingerX: 200,
      fingerY: 300,
      pointerDownEdge: true,
      pointerHeld: true,
    });
    expect(i.pressed).toBe(true);
    expect(i.x).toBe(200);
    expect(i.y).toBe(300);
    // Stored virtual point is unchanged (cursor comes back where it was).
    expect(t.x).toBe(100);
    expect(t.y).toBe(150);
    expect(t.tool).toBe("look");
  });

  it("confirm still aims at the virtual point while suspendVirtual", () => {
    const t = new TouchInput();
    t.setTool("take");
    t.x = 80;
    t.y = 90;
    t.suspendVirtual = true;
    t.confirm();
    const i = input();
    t.apply(i, {
      modal: false,
      fingerX: 400,
      fingerY: 400,
      pointerDownEdge: false,
      pointerHeld: false,
    });
    expect(i.pressed).toBe(true);
    expect(i.x).toBe(80);
    expect(i.y).toBe(90);
  });

  it("suspendVirtual does not drag the stored virtual cursor", () => {
    const t = new TouchInput();
    t.setTool("look");
    t.x = 320;
    t.y = 240;
    t.suspendVirtual = true;
    t.pointerDown(100, 100);
    t.pointerMove(100 + 40, 100 + 20);
    t.pointerUp();
    expect(t.x).toBe(320);
    expect(t.y).toBe(240);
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

  it("item cursor stays virtual while the coat tool is selected", () => {
    const t = new TouchInput();
    t.setTool("coat");
    t.setItemCursor(true);
    t.pointerDown(200, 200);
    t.pointerMove(200 + 30, 200 + 20);
    t.pointerUp();
    const i = input();
    t.apply(i, {
      modal: false,
      fingerX: 10,
      fingerY: 10,
      pointerDownEdge: false,
      pointerHeld: false,
    });
    expect(i.x).toBe(350);
    expect(i.y).toBe(260);
  });
});
