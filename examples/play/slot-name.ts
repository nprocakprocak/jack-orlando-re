// Touchscreen only: raise the native soft keyboard for a slot description.
// Enter / Done confirms; dismissing the keyboard (Back, blur) cancels the edit.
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
  speculativeFocus(): void;
  onInput(): void;
  onKeyDown(e: KeyboardEvent): void;
  onBlur(): void;
  onTouchUi(ui: SlotNameUi): void;
};

let session: Session | null = null;
let pageBound = false;

/** Drive the hidden slot-name input from touchUi. Call from the shared onTouchUi. */
export function syncSlotNameUi(ui: SlotNameUi): void {
  session?.onTouchUi(ui);
}

/**
 * Bind once per page; each mount replaces the active session so remounts do not
 * stack listeners. Wire `syncSlotNameUi` from the player's onTouchUi.
 */
export function bindSlotNameInput(player: PlayerHandle): void {
  const input = document.getElementById("slot-name-input");
  const canvas = document.getElementById("screen");
  if (!(input instanceof HTMLInputElement) || !(canvas instanceof HTMLCanvasElement)) return;

  let slotSaveOpen = false;
  let activeSlot = -1;
  let synced = "";
  let confirmed = false;
  let editing = false;
  /** Focus during pointerup (user gesture) before the engine starts the field. */
  let speculative = false;

  const send = (key: string): void => {
    player.keyDown(key);
  };

  const applyValue = (raw: string): void => {
    const next = [...raw].slice(0, DESCRIPTION_MAX).join("");
    for (const key of keysToReach(synced, next)) send(key);
    synced = next;
    if (input.value !== next) input.value = next;
  };

  session = {
    speculativeFocus() {
      if (!slotSaveOpen || editing) return;
      speculative = true;
      input.focus({ preventScroll: true });
    },
    onInput() {
      if (!editing) return;
      applyValue(input.value);
    },
    onKeyDown(e) {
      if (!editing) return;
      if (e.key === "Enter") {
        e.preventDefault();
        confirmed = true;
        send("Enter");
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        confirmed = true;
        send("Escape");
      }
    },
    onBlur() {
      if (speculative && !editing) {
        speculative = false;
        return;
      }
      if (!editing || confirmed) return;
      // Soft keyboard dismissed (Back / hide): cancel the description edit only.
      send("Escape");
    },
    onTouchUi(ui) {
      slotSaveOpen = ui.slotSaveOpen;

      if (ui.editingSlot < 0) {
        if (speculative) {
          speculative = false;
          if (document.activeElement === input) input.blur();
        }
        if (!editing) return;
        editing = false;
        activeSlot = -1;
        synced = "";
        confirmed = false;
        if (document.activeElement === input) input.blur();
        return;
      }

      const slotChanged = ui.editingSlot !== activeSlot;
      const wasIdle = !editing;
      editing = true;
      activeSlot = ui.editingSlot;
      confirmed = false;
      speculative = false;

      if (wasIdle || slotChanged) {
        synced = ui.editText ?? "";
        input.value = synced;
        if (document.activeElement !== input) input.focus({ preventScroll: true });
      }
    },
  };

  if (pageBound) return;
  pageBound = true;

  // Slot press fires on pointer up in the next frame; iOS needs focus in this gesture.
  canvas.addEventListener(
    "pointerup",
    () => {
      session?.speculativeFocus();
    },
    true,
  );
  input.addEventListener("input", () => session?.onInput());
  input.addEventListener("keydown", (e) => session?.onKeyDown(e));
  input.addEventListener("blur", () => session?.onBlur());
}
