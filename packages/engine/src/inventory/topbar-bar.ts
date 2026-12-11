import type { Font } from "../formats/fnt";
import { ANIM_ROLLUP, NoticeStrip } from "../keys/notice";
import type { Surface16 } from "../render/surface";
import type { Inventory } from "./model";
import {
  BAR_CLOSE_Y,
  BAR_HIDDEN_Y,
  BAR_OPEN_Y,
  BAR_SHOWN_Y,
  BAR_SLIDE,
  DROP_BOX,
  END_VISIBLE,
  LEFT_BOX,
  NOTICE_Y_BAR,
  OPTIONS_BOX,
  RIGHT_BOX,
  SLOT_W,
  STRIP_BOX,
  inside,
  type BarInput,
  type BarOverlay,
  type BarState,
  type TopBarHost,
  type TopBarImages,
} from "./topbar";
import { barFrameOverlay, stripImage as buildStrip, topBarSceneOverlays } from "./topbar-draw";
import { armTouchTap, resolveTouchTap, touchTapMoved, type TouchTap } from "./touch-tap";
import { stepBarFingerScroll, type TouchScroll } from "./touch-scroll";

const UNKNOWN_NAME = Uint8Array.from("???", (c) => c.charCodeAt(0));

export class TopBar {
  state: BarState = "closed";
  /** `g_topBarY` */
  y = BAR_HIDDEN_Y;
  /** strip offset `off0..−max` (px) */
  offset = 0;
  /** `g_barMacroExclusive008f6913`: a combine macro of the bar runs; the bar does not open until it ends (see) */
  exclusive = false;
  /** cursor mode the bar wants: 4 hand over the strip, 0 elsewhere, 5 item in hand */
  cursorMode = 0;
  /** `g_cursorIdle`: false over an occupied slot */
  cursorIdle = true;
  /** Host touchscreen: no Y-hover open; item pick is tap-release, not press-drag. */
  touchscreen = false;
  readonly notice = new NoticeStrip();
  mouseX = 0;
  mouseY = 0;
  private armed = true;
  private needLeave = false;
  /** Touch coat open: ignore y-close until `closeNow`; clicks wait for a real held pointer. */
  private stayOpen = false;
  private stayArmed = false;
  private touchTap: TouchTap | null = null;
  private touchDrag: TouchScroll | null = null;
  private macroName: string | null = null;
  private scrollDir: -1 | 0 | 1 = 0;
  private scrollSpeed = 4;
  private optionsDown = false;
  private hoverSlot = -1;

  constructor(
    readonly inv: Inventory,
    private readonly images: TopBarImages,
    private readonly font: Font,
    private readonly host: TopBarHost,
  ) {}

  /** The bar takes the mouse (sliding in, open, sliding out); the scene stands still. */
  get isOpen(): boolean {
    return this.state !== "closed";
  }

  /** Slots of the active region = positions of the strip. [deviation] the original strip held 54 slots; this one the whole region. */
  get positions(): number {
    const [a, b] = this.inv.region();
    return b - a;
  }

  /** Smallest offset: the last `END_VISIBLE` positions at the right edge (−45·0x2c = −0x7bc with the original 54 slots). */
  get minOffset(): number {
    return -Math.max(0, this.positions - END_VISIBLE) * SLOT_W;
  }

  /** Inventory slot at the pointer, −1 outside the strip or beyond the region. */
  slotAt(x: number, y: number): number {
    if (!inside(STRIP_BOX, x, y)) return -1;
    const i = Math.floor((x - this.offset - STRIP_BOX.x0) / SLOT_W);
    if (i < 0 || i >= this.positions) return -1;
    return this.inv.region()[0] + i;
  }

  /**
   * One frame. `free` = the game may let the bar open (scene playing, no script holds the player, no dialog, no menu).
   * Closed: opens on the top edge; open: drives the strip, the notice and the clicks.
   */
  frame(input: BarInput, free: boolean): void {
    this.mouseX = input.x;
    this.mouseY = input.y;
    if (this.macroName && !this.host.macroActive(this.macroName)) {
      this.macroName = null;
      this.exclusive = false;
    }
    if (!input.down && !input.pressed) this.armed = true;
    if (input.y > 8) this.needLeave = false;
    switch (this.state) {
      case "closed":
        if (
          free &&
          !this.exclusive &&
          !this.needLeave &&
          !this.touchscreen &&
          input.inWindow &&
          input.y <= BAR_OPEN_Y
        ) {
          this.begin();
        }
        return;
      case "opening":
        this.slide(BAR_SLIDE);
        this.noticeTick();
        if (!this.stayOpen && input.y > BAR_CLOSE_Y) this.startClosing();
        return;
      case "closing":
        this.slide(-BAR_SLIDE);
        this.noticeTick();
        return;
      case "open":
        this.openFrame(input);
        return;
    }
  }

  private clearTouch(): void {
    this.touchTap = null;
    this.touchDrag = null;
  }

  private begin(): void {
    this.state = "opening";
    this.y = BAR_HIDDEN_Y;
    this.offset = 0;
    this.scrollDir = 0;
    this.optionsDown = false;
    this.hoverSlot = -1;
    this.clearTouch();
    this.armed = false;
    this.cursorMode = this.inv.held ? 5 : 0;
    this.cursorIdle = true;
  }

  private slide(dy: number): void {
    this.y += dy;
    if (dy > 0 && this.y >= BAR_SHOWN_Y) {
      this.y = BAR_SHOWN_Y;
      this.state = "open";
    } else if (dy < 0 && this.y <= BAR_HIDDEN_Y) this.closeNow();
  }

  /** [hypothesis] the original leaves the bar down (nothing cleans `g_topBarY`): it rolls back 6 px per frame. */
  private startClosing(): void {
    this.state = "closing";
    this.scrollDir = 0;
    this.optionsDown = false;
    this.hoverSlot = -1;
    this.clearTouch();
    this.cursorIdle = true;
    if (this.notice.shown) this.notice.anim = ANIM_ROLLUP;
  }

  /** Touch coat button: open (or reverse a close) and keep the bar up mid-screen. */
  requestOpen(): void {
    if (this.state === "open" || this.state === "opening") {
      this.stayOpen = true;
      this.stayArmed = false;
      return;
    }
    if (this.state === "closing") {
      this.state = "opening";
      this.scrollDir = 0;
      this.optionsDown = false;
      this.hoverSlot = -1;
    } else this.begin();
    this.stayOpen = true;
    this.stayArmed = false;
  }

  /** Back to the folded state at once (the options menu opens in the same frame; the end of the slide). */
  closeNow(): void {
    this.state = "closed";
    this.y = BAR_HIDDEN_Y;
    this.scrollDir = 0;
    this.optionsDown = false;
    this.hoverSlot = -1;
    this.clearTouch();
    this.stayOpen = false;
    this.stayArmed = false;
    this.needLeave = this.mouseY <= 8;
    this.cursorMode = 0;
    this.cursorIdle = true;
    const n = this.notice;
    n.shown = false;
    n.state = 0;
    n.anim = 0;
    n.slot = 0xffff;
  }

  private noticeTick(): void {
    if (this.notice.shown) this.notice.tickAnim();
  }

  private openFrame(input: BarInput): void {
    const { x, y } = input;
    if (this.stayOpen && input.down) this.stayArmed = true;
    if (!this.stayOpen && y > BAR_CLOSE_Y) return this.startClosing();
    // Touch: a real away tap below the strip closes; Y alone must not (virtual cursor is mid-screen).
    if (this.stayOpen && this.touchscreen && this.stayArmed && input.pressed && y > BAR_CLOSE_Y) {
      return this.startClosing();
    }
    this.scroll(input);
    if (this.touchscreen) {
      const f = stepBarFingerScroll(
        this.touchDrag,
        this.offset,
        input,
        inside(STRIP_BOX, x, y),
        !!this.inv.held,
        SLOT_W,
        this.minOffset,
      );
      this.touchDrag = f.drag;
      this.offset = f.offset;
      if (f.scrolled) {
        this.touchTap = null;
        this.scrollDir = 0;
        this.dropNotice();
      }
    }
    const inv = this.inv;
    const over = this.scrollDir === 0 && !this.touchDrag?.scrolling ? this.slotAt(x, y) : -1;
    const occupied = over >= 0 && !!inv.slots[over];
    this.cursorMode = inv.held ? 5 : inside(STRIP_BOX, x, y) ? 4 : 0;
    this.cursorIdle = !occupied;
    this.hover(input, over, occupied);
    if (this.stayOpen && !this.stayArmed) return;
    if (this.optionsDown && !input.down) {
      this.optionsDown = false;
      if (inside(OPTIONS_BOX, x, y)) {
        this.closeNow();
        this.host.requestOptions();
        return;
      }
    }
    if (input.pressed && inside(OPTIONS_BOX, x, y)) this.optionsDown = true;
    if (input.pressed && this.scrollDir === 0 && !this.touchDrag?.scrolling) {
      if (inside(LEFT_BOX, x, y)) return this.startScroll(1, 4);
      if (inside(RIGHT_BOX, x, y)) return this.startScroll(-1, 4);
    }
    if (input.rightPressed && this.scrollDir === 0) {
      if (inside(LEFT_BOX, x, y)) return this.startScroll(1, 8);
      if (inside(RIGHT_BOX, x, y)) return this.startScroll(-1, 8);
    }
    this.slotPointer(input, over);
  }

  /** Mouse: pick on press. Touchscreen empty hand: pick on tap-release (drag does not pull). */
  private slotPointer(input: BarInput, over: number): void {
    const { x, y } = input;
    if (this.touchscreen && !this.inv.held) {
      if (input.pressed && this.armed && over >= 0) this.touchTap = armTouchTap(x, y, over);
      else if (input.down && this.touchTap && touchTapMoved(this.touchTap, x, y)) this.touchTap = null;
      else if (!input.down && this.touchTap) {
        const slot = resolveTouchTap(this.touchTap, x, y, over);
        this.touchTap = null;
        if (slot !== null && this.armed) {
          this.click(slot, x, y);
          // Pick completed on release: stay armed so the next press (Ok / combine) is not ignored.
          this.armed = true;
        }
      }
      return;
    }
    this.touchTap = null;
    if (input.pressed && this.armed) this.click(over, x, y);
  }

  /**
   * [deviation]: one notch of the mouse wheel = one click of an arrow at speed 4 (scrolls on to the slot boundary).
   * Down = the right arrow (towards the later slots). Only with the bar fully open; ignored while it scrolls and at the
   * ends. Returns true when the bar takes the wheel (the page then calls preventDefault).
   */
  wheel(dir: 1 | -1): boolean {
    if (this.state !== "open") return false;
    if (this.scrollDir !== 0) return true;
    const sdir = dir > 0 ? -1 : 1;
    if (sdir > 0 ? this.offset >= 0 : this.offset <= this.minOffset) return true;
    this.startScroll(sdir, 4);
    return true;
  }

  private startScroll(dir: 1 | -1, speed: number): void {
    this.scrollDir = dir;
    this.scrollSpeed = speed;
    this.clearTouch();
    this.dropNotice();
  }

  /** `off` moves 4 px (8 with the right button) per frame towards the arrow's end, on until it sits on a slot boundary. */
  private scroll(input: BarInput): void {
    if (this.scrollDir === 0) return;
    const dir = this.scrollDir;
    const min = this.minOffset;
    this.offset = Math.max(min, Math.min(0, this.offset + dir * this.scrollSpeed));
    const atEnd = dir > 0 ? this.offset >= 0 : this.offset <= min;
    const held = this.scrollSpeed === 8 ? input.right : input.down;
    if (atEnd || (this.offset % SLOT_W === 0 && !held)) this.scrollDir = 0;
  }

  private dropNotice(): void {
    if (this.notice.shown && this.notice.anim !== ANIM_ROLLUP) this.notice.anim = ANIM_ROLLUP;
    this.hoverSlot = -1;
  }

  /** The name of the occupied slot under the pointer (hand empty), rolled up when the pointer leaves or moves to another slot. */
  private hover(_input: BarInput, slot: number, occupied: boolean): void {
    const n = this.notice;
    if (n.shown) this.noticeTick();
    if (this.inv.held || !occupied) {
      this.hoverSlot = -1;
      if (n.shown && n.anim !== ANIM_ROLLUP) n.anim = ANIM_ROLLUP;
      return;
    }
    if (slot !== this.hoverSlot && n.shown && n.anim !== ANIM_ROLLUP) n.anim = ANIM_ROLLUP;
    this.hoverSlot = slot;
    if (!n.shown && n.state === 0) {
      const file = this.inv.slots[slot]!.name;
      n.show(NOTICE_Y_BAR, this.host.itemName(file) ?? UNKNOWN_NAME, this.font, slot);
    }
  }

  /** A left click on the strip: take an item, put it into an empty slot, or combine it with the item there. */
  private click(slot: number, x: number, y: number): void {
    const inv = this.inv;
    if (slot < 0) return;
    if (!inv.held) {
      if (inv.slots[slot] && inv.pull(slot)) {
        this.armed = false;
        this.cursorMode = 5;
        this.dropNotice();
      }
      return;
    }
    if (!inside(DROP_BOX, x, y)) return;
    const there = inv.slots[slot];
    if (!there) {
      if (inv.placeAt(slot)) {
        this.armed = false;
        this.cursorMode = 4;
      }
      return;
    }
    const name = `${inv.held.name}-${there.name}`;
    if (this.host.startMacro(name)) {
      inv.limbo = inv.held;
      inv.held = null;
      this.armed = false;
      this.exclusive = true;
      this.macroName = name;
      this.cursorMode = 4;
      this.startClosing();
    } // no macro: the code has no branch, the item stays in the hand
  }

  // --- drawing ------------------------------------------------------------------------------------------------------

  /** The strip window (`STRIP_W × 48`): `BELKA.BM` repeated, the items of the region at their positions. */
  stripImage(): Surface16 {
    const [first] = this.inv.region();
    return buildStrip(this.images, this.offset, this.positions, first, this.inv.slots);
  }

  /** The bar's pictures at the current height (empty while closed), then the item-name strip over the scene. */
  overlays(scene: Surface16, scrollX: number): BarOverlay[] {
    return topBarSceneOverlays(this.state === "closed", this.notice, scene, scrollX, {
      images: this.images,
      y: this.y,
      optionsDown: this.optionsDown,
      mouseX: this.mouseX,
      mouseY: this.mouseY,
      scrollDir: this.scrollDir,
      strip: this.stripImage(),
    });
  }

  /** `RAMKA.BM` under the pointer while an item is held; `active` is the caller's other gates. */
  frameOverlay(x: number, y: number, active = true): BarOverlay | null {
    return barFrameOverlay(this.images, !!this.inv.held, x, y, active);
  }
}
