// Touchscreen play: virtual cursor (drag + Ok) vs finger-as-pointer taps.

import type { PlayInput } from "jack-orlando-re/play";

export type TouchTool = "none" | "look" | "take" | "hit" | "shoot" | "coat";

/** Verb modes for the palette tools (CursorMode). */
export const TOUCH_VERB: Record<Exclude<TouchTool, "none" | "coat">, number> = {
  look: 1,
  hit: 2,
  shoot: 3,
  take: 4,
};

const SCREEN_W = 640;
const SCREEN_H = 480;
const CENTER_X = 320;
const CENTER_Y = 240;
/** Screen pixels before a move counts as a drag (no click on release). */
export const TOUCH_DRAG_PX = 10;

/**
 * Inventory open with an item already in hand: a later tap (not drag) should close
 * the inventory the same way as the coat palette button — unless the virtual cursor
 * is over another inventory item, which should combine instead.
 */
export function touchTapClosesInventory(
  ui: { coatOpen: boolean; held: boolean } | null | undefined,
  overOccupiedItem = false,
): boolean {
  return !!(ui?.coatOpen && ui.held && !overOccupiedItem);
}

/** Held item over an occupied coat/bar slot: tap should confirm (combine), not close. */
export function touchTapCombinesInventory(
  ui: { coatOpen: boolean; held: boolean } | null | undefined,
  overOccupiedItem: boolean,
): boolean {
  return !!(ui?.coatOpen && ui.held && overOccupiedItem);
}

/** Occupied inventory slot under screen coordinates while the coat or bar is open. */
export function inventoryOccupiedAt(
  game:
    | {
        inventory: { slots: readonly (unknown | null)[] };
        coat: { isOpen: boolean; slotAt(x: number, y: number): number } | null;
        bar: { isOpen: boolean; slotAt(x: number, y: number): number } | null;
      }
    | null
    | undefined,
  x: number,
  y: number,
): boolean {
  if (!game) return false;
  const slot = game.coat?.isOpen ? game.coat.slotAt(x, y) : game.bar?.isOpen ? game.bar.slotAt(x, y) : -1;
  return slot >= 0 && slot < game.inventory.slots.length && game.inventory.slots[slot] != null;
}

/**
 * Virtual drag layer is live and Ok is enabled: a tap (not drag) should fire Ok
 * at the drawn cursor. Finger taps that already reach the game are left alone.
 */
export function touchTapConfirmsOk(ui: { usable: boolean } | null | undefined, dragOverlay: boolean): boolean {
  return !!(dragOverlay && ui?.usable);
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}

function isVerbTool(tool: TouchTool): tool is Exclude<TouchTool, "none" | "coat"> {
  return tool !== "none" && tool !== "coat";
}

/**
 * Tracks the touch tool, the virtual cursor, and whether a finger stroke is a drag.
 * The host decides when the virtual cursor is active (verb tool, or an item in hand).
 */
export class TouchInput {
  tool: TouchTool = "none";
  x = CENTER_X;
  y = CENTER_Y;
  /** Item-in-hand cursor: same drag + Ok path as a verb tool. */
  itemCursor = false;
  /**
   * Game cursor is hidden (script lock, answer menu): drop the drag layer so finger
   * taps click. The selected tool stays; Ok still uses the stored virtual point.
   */
  suspendVirtual = false;
  private fingerDown = false;
  private lastFingerX = 0;
  private lastFingerY = 0;
  private originX = 0;
  private originY = 0;
  private dragged = false;
  private confirmPressed = false;

  /** Verb / item: drag moves the drawn cursor; taps do not click. */
  get virtualActive(): boolean {
    return isVerbTool(this.tool) || this.itemCursor;
  }

  /** Virtual drag layer is live (not suspended while the game cursor is hidden). */
  get dragOverlay(): boolean {
    return this.virtualActive && !this.suspendVirtual;
  }

  setTool(tool: TouchTool): void {
    const wasVirtual = this.virtualActive;
    this.tool = tool;
    if (this.virtualActive && !wasVirtual) this.center();
  }

  /** Enter or leave the held-item cursor. Re-entering centres the cursor. */
  setItemCursor(on: boolean): void {
    if (on === this.itemCursor) return;
    const wasVirtual = this.virtualActive;
    this.itemCursor = on;
    if (this.virtualActive && !wasVirtual) this.center();
  }

  center(): void {
    this.x = CENTER_X;
    this.y = CENTER_Y;
  }

  pointerDown(sx: number, sy: number): void {
    this.fingerDown = true;
    this.dragged = false;
    this.originX = sx;
    this.originY = sy;
    this.lastFingerX = sx;
    this.lastFingerY = sy;
  }

  pointerMove(sx: number, sy: number): void {
    if (!this.fingerDown) {
      this.lastFingerX = sx;
      this.lastFingerY = sy;
      return;
    }
    const dx = sx - this.lastFingerX;
    const dy = sy - this.lastFingerY;
    this.lastFingerX = sx;
    this.lastFingerY = sy;
    if (Math.hypot(sx - this.originX, sy - this.originY) >= TOUCH_DRAG_PX) this.dragged = true;
    if (this.dragOverlay) {
      this.x = clamp(this.x + dx, 0, SCREEN_W - 1);
      this.y = clamp(this.y + dy, 0, SCREEN_H - 1);
    }
  }

  pointerUp(): { dragged: boolean } {
    const dragged = this.dragged;
    this.fingerDown = false;
    this.dragged = false;
    return { dragged };
  }

  /**
   * Ok button: one-frame left click. Virtual tools use the drawn cursor; otherwise
   * the host applies the press at the finger (talk skip with no verb selected).
   */
  confirm(): void {
    this.confirmPressed = true;
  }

  /**
   * Write into the shared PlayInput for this frame.
   * `modal`: start / menu / coat / dialog — finger position, normal clicks.
   * `fingerX/Y`: mapped canvas coordinates of the active pointer.
   * A virtual cursor (verb / held item) keeps its own x/y even while modal, so a
   * refusal line does not yank the drawn item to the last finger (e.g. near Ok).
   * While `suspendVirtual`, finger taps click (answer menu) without moving the
   * stored virtual point; Ok / confirm still aims at that point.
   */
  apply(
    input: PlayInput,
    opts: {
      modal: boolean;
      fingerX: number;
      fingerY: number;
      pointerDownEdge: boolean;
      pointerHeld: boolean;
    },
  ): void {
    // Ok / confirm always latches pressed (including while talking makes the host modal).
    if (this.confirmPressed) {
      input.pressed = true;
      input.down = true;
      this.confirmPressed = false;
      if (this.virtualActive) {
        input.x = this.x;
        input.y = this.y;
        input.inWindow = true;
        return;
      }
    }
    if (this.dragOverlay) {
      input.x = this.x;
      input.y = this.y;
      input.inWindow = true;
      if (!opts.pointerHeld) input.down = false;
      return;
    }
    input.x = opts.fingerX;
    input.y = opts.fingerY;
    input.inWindow = true;
    // pointerdown latches pressed until the host clears it after game.frame —
    // do not clear it on the per-frame syncTouch(false) call.
    if (opts.pointerDownEdge) {
      input.pressed = true;
      input.down = true;
    }
    if (!opts.pointerHeld) input.down = false;
  }
}
