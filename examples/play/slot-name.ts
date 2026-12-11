// Touchscreen only: raise the native soft keyboard for a slot description.
// Enter / Ok / Done confirms (form submit — Android often skips keydown Enter).
// Dismissing the keyboard (Back / visualViewport) cancels the edit.
// Desktop keeps window keydown → game.keyDown; this module never focuses there.

import type { PlayerHandle } from "jack-orlando-browser";
import { DESCRIPTION_MAX } from "jack-orlando-re/save";

/** Keys that turn `from` into `to` (common prefix, then Backspace / chars). */
export function keysToReach(from: string, to: string): string[] {
  const a = [...from];
  const b = [...to].slice(0, DESCRIPTION_MAX);
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  const keys: string[] = [];
  for (let j = a.length; j > i; j--) keys.push("Backspace");
  for (let j = i; j < b.length; j++) keys.push(b[j]!);
  return keys;
}

export type SlotNameUi = {
  slotSaveOpen: boolean;
  editingSlot: number;
  editText: string | null;
};

type Session = {
  afterPointerUp(): void;
  onInput(): void;
  onKeyDown(e: KeyboardEvent): void;
  onSubmit(e: Event): void;
  onBlur(): void;
  onViewport(): void;
  onTouchUi(ui: SlotNameUi): void;
  pinScroll(): void;
};

let session: Session | null = null;
let pageBound = false;

/** Drive the hidden slot-name input from touchUi. Call from the shared onTouchUi. */
export function syncSlotNameUi(ui: SlotNameUi): void {
  session?.onTouchUi(ui);
}

function keyboardOpen(): boolean {
  const vv = window.visualViewport;
  if (!vv) return false;
  // Soft keyboard shrinks the visual viewport; Back restores it without always blurring.
  return vv.height < window.innerHeight - 120;
}

/**
 * Bind once per page; each mount replaces the active session so remounts do not
 * stack listeners. Wire `syncSlotNameUi` from the player's onTouchUi.
 */
export function bindSlotNameInput(player: PlayerHandle): void {
  const form = document.getElementById("slot-name-form");
  const input = document.getElementById("slot-name-input");
  const canvas = document.getElementById("screen");
  if (
    !(form instanceof HTMLFormElement) ||
    !(input instanceof HTMLInputElement) ||
    !(canvas instanceof HTMLCanvasElement)
  ) {
    return;
  }

  let slotSaveOpen = false;
  let activeSlot = -1;
  let synced = "";
  let confirmed = false;
  let editing = false;
  let wasKeyboardOpen = false;
  let focusTries = 0;
  let lockedScrollX = 0;
  let lockedScrollY = 0;

  const send = (key: string): void => {
    player.keyDown(key);
  };

  const applyValue = (raw: string): void => {
    const next = [...raw].slice(0, DESCRIPTION_MAX).join("");
    for (const key of keysToReach(synced, next)) send(key);
    synced = next;
    if (input.value !== next) input.value = next;
  };

  const pinScroll = (): void => {
    window.scrollTo(lockedScrollX, lockedScrollY);
  };

  const lockPageScroll = (): void => {
    lockedScrollX = window.scrollX;
    lockedScrollY = window.scrollY;
    document.body.classList.add("slot-name-edit");
    pinScroll();
  };

  const unlockPageScroll = (): void => {
    document.body.classList.remove("slot-name-edit");
    pinScroll();
  };

  const dismissKeyboard = (): void => {
    if (document.activeElement === input) input.blur();
  };

  const raiseKeyboard = (): void => {
    lockPageScroll();
    if (document.activeElement !== input) input.focus({ preventScroll: true });
    pinScroll();
    // Android may scroll on the next frames when the IME opens.
    requestAnimationFrame(pinScroll);
    requestAnimationFrame(() => requestAnimationFrame(pinScroll));
    wasKeyboardOpen = keyboardOpen();
  };

  const confirmEdit = (): void => {
    if (!editing || confirmed) return;
    confirmed = true;
    applyValue(input.value);
    send("Enter");
    dismissKeyboard();
    unlockPageScroll();
  };

  const cancelEdit = (): void => {
    if (!editing || confirmed) return;
    confirmed = true;
    send("Escape");
    dismissKeyboard();
    unlockPageScroll();
  };

  session = {
    pinScroll,
    // Focus only after the engine has consumed the slot press. Focusing during
    // pointerup cancels the tap on Android, so the field never opens and Ok/Back no-op.
    afterPointerUp() {
      if (!slotSaveOpen) return;
      focusTries = 8;
      const tick = (): void => {
        if (!focusTries--) return;
        if (editing) {
          raiseKeyboard();
          return;
        }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    },
    onInput() {
      if (!editing) return;
      applyValue(input.value);
    },
    onKeyDown(e) {
      if (!editing) return;
      const enter = e.key === "Enter" || e.keyCode === 13;
      if (enter) {
        e.preventDefault();
        confirmEdit();
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        cancelEdit();
      }
    },
    onSubmit(e) {
      e.preventDefault();
      confirmEdit();
    },
    onBlur() {
      if (!editing || confirmed) return;
      // Android Ok/Done often blurs without keydown Enter; that means confirm.
      // Back usually keeps focus and only restores the visual viewport (onViewport).
      confirmEdit();
    },
    onViewport() {
      const open = keyboardOpen();
      if (
        editing &&
        wasKeyboardOpen &&
        !open &&
        !confirmed &&
        document.activeElement === input
      ) {
        // Soft keyboard closed with the field still focused (typical Android Back).
        cancelEdit();
      }
      wasKeyboardOpen = open;
    },
    onTouchUi(ui) {
      slotSaveOpen = ui.slotSaveOpen;

      if (ui.editingSlot < 0) {
        if (!editing) return;
        editing = false;
        activeSlot = -1;
        synced = "";
        confirmed = false;
        wasKeyboardOpen = false;
        dismissKeyboard();
        unlockPageScroll();
        return;
      }

      const slotChanged = ui.editingSlot !== activeSlot;
      const wasIdle = !editing;
      editing = true;
      activeSlot = ui.editingSlot;
      confirmed = false;

      if (wasIdle || slotChanged) {
        synced = ui.editText ?? "";
        input.value = synced;
        raiseKeyboard();
      }
    },
  };

  if (pageBound) return;
  pageBound = true;

  canvas.addEventListener(
    "pointerup",
    () => {
      session?.afterPointerUp();
    },
    true,
  );
  form.addEventListener("submit", (e) => session?.onSubmit(e));
  input.addEventListener("input", () => session?.onInput());
  input.addEventListener("keydown", (e) => session?.onKeyDown(e));
  input.addEventListener("blur", () => session?.onBlur());
  window.addEventListener(
    "scroll",
    () => {
      if (document.body.classList.contains("slot-name-edit")) session?.pinScroll();
    },
    { passive: true },
  );
  window.visualViewport?.addEventListener("resize", () => {
    if (document.body.classList.contains("slot-name-edit")) session?.pinScroll();
    session?.onViewport();
  });
  window.visualViewport?.addEventListener("scroll", () => {
    if (document.body.classList.contains("slot-name-edit")) session?.pinScroll();
    session?.onViewport();
  });
}
