// Touch host helpers: coat toggle, stow the held item, usable-cursor snapshot.

import { DIK_COAT } from "../inventory";
import { mapAvailableIn, sceneChapter, sceneNumber } from "../keys";
import type { GameState } from "./game-state";
import { deathSequence } from "./game-film";
import { playerHeld } from "./game-frame";
import { inv, openCoat } from "./game-inventory";
import { keyContext } from "./game-keys";
import { touchscreenCursorVisible } from "./game-view";

/**
 * Whether touch may open the coat / bar (same gates as F1 and as `barFrame`'s free flag).
 * Closing an already open inventory stays allowed.
 */
export function canOpenInventory(this: GameState): boolean {
  if (this.phase !== "playing") return false;
  // Dialog / spoken line: F1 and the bar stay closed.
  if (this.dialog?.talking || this.dialog?.menu) return false;
  if (this.bar) {
    return (
      !playerHeld.call(this) &&
      !this.bullet.open &&
      !this.notice.shown &&
      !this.pendingScene &&
      !this.pendingMovie &&
      !this.pendingFilm
    );
  }
  // F1 coat branch in keyActions (cursorEnabled is !playerHeld).
  const c = keyContext.call(this);
  return (
    !c.bulletMenuOpen &&
    !c.facesShown &&
    c.menuVar &&
    c.cursorEnabled &&
    !c.barFlag &&
    !c.noticeShown &&
    !c.macroActive &&
    !c.topBarOpen
  );
}

/** Touch host: coat / bar open or close; returns whether the inventory UI changed. */
export function toggleCoat(this: GameState): boolean {
  if (this.phase !== "playing") return false;
  if (this.coat?.isOpen) {
    this.coat.keyDown(DIK_COAT.F1);
    return true;
  }
  if (this.bar?.isOpen) {
    this.bar.closeNow();
    this.cursor.mode = this.inventory.held ? 5 : this.verbMode;
    this.armed = false;
    this.talkArmed = false;
    this.waitRelease = true;
    return true;
  }
  // Script lock / dialog: same as F1 — the coat button does nothing.
  if (!canOpenInventory.call(this)) return false;
  // Closed with an item in hand: cancel the item cursor; the next press opens inventory.
  if (this.inventory.held) return stowHeldItem.call(this);
  if (this.bar) {
    inv.call(this);
    this.bullet.close();
    this.bar.requestOpen();
    // Swallow any leftover press so openFrame does not treat it as Options / a slot click.
    this.waitRelease = true;
    this.armed = false;
    return true;
  }
  if (!openCoat.call(this)) return false;
  // Touch HTML open: lastInput.down is usually already false, so force one swallowed frame.
  this.coatWait = true;
  return true;
}

/** Touch host: put the held item back into the coat and return to the pointer verb. */
export function stowHeldItem(this: GameState): boolean {
  if (!this.inventory.held) return false;
  inv.call(this).putBack();
  this.cursor.mode = this.verbMode = 0;
  return true;
}

/**
 * True when the play cursor is not drawn (script lock, death, answer menu, or an
 * unselected touchscreen cursor). The touch host then drops the virtual-cursor
 * drag layer so finger taps can hit answer rows; the selected tool stays as it is.
 */
export function touchCursorHidden(this: GameState): boolean {
  if (this.phase !== "playing" || !this.interpreter) return true;
  if (deathSequence.call(this)) return true;
  // Script lock hides the cursor; the answer menu needs finger taps on the rows.
  if (this.interpreter.playerLocked() || this.dialog?.menu) return true;
  return !touchscreenCursorVisible(
    !!this.opts.touchscreen,
    this.cursor.mode,
    this.verbMode,
    this.touchExitMode,
  );
}

/** Snapshot for the touch Ok button and the coat tool state. */
export function touchUi(this: GameState): {
  usable: boolean;
  mode: number;
  coatOpen: boolean;
  held: boolean;
  talking: boolean;
  cursorHidden: boolean;
  /** Night map scenes only (same gate as M / toggleMiniMap). */
  mapAvailable: boolean;
  /** `GUN = 1`: the Colt verb exists. */
  gun: boolean;
  /** Save slot window is open (name entry may start). */
  slotSaveOpen: boolean;
  /** Slot description field open: slot index, or -1 when idle. */
  editingSlot: number;
  /** Text in that field, or null when not editing. */
  editText: string | null;
} {
  const mode = this.cursor.mode;
  const talking = !!(this.dialog?.talking && this.settings.talkInterrupt !== 0);
  const n = sceneNumber(this.sceneName);
  const coatOpen = !!(this.coat?.isOpen || this.bar?.isOpen);
  const held = !!this.inventory.held;
  // Ok confirms a verb / held-item cursor, not a latched exit arrow.
  const toolCursor = this.verbMode !== 0 || mode === 5;
  // Over a reacting target: use the tool. Held item, closed inventory, idle (no
  // RAMKA): a tap / Ok click puts it back — same as a desktop click into nothing.
  const canUse = !this.cursor.idle && mode !== 0 && toolCursor;
  const canCancelHeld = held && !coatOpen && this.cursor.idle && mode === 5;
  const slotWin = this.slotUi?.win;
  return {
    // Ok is also the talk-skip control while a line is spoken (cursor often idle then).
    usable: canUse || canCancelHeld || talking,
    mode,
    coatOpen,
    held,
    talking,
    cursorHidden: touchCursorHidden.call(this),
    mapAvailable: mapAvailableIn(sceneChapter(n), n),
    gun: this.vars.get("GUN") === 1,
    slotSaveOpen: this.slotUi?.kind === "save",
    editingSlot: slotWin?.editingSlot ?? -1,
    editText: slotWin?.editText ?? null,
  };
}
