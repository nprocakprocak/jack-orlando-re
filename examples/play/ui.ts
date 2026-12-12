// Page chrome: ZIP drop zone, touch tool palette, and the dialogs.
//
// The file input stays #zip so zip.ts can keep listening for change.
// This module only opens that input and forwards a dropped archive.
// Keyboard shortcuts live in index.html as #keys and stay visible in their dialog.

import type { PlayerHandle, TouchTool } from "jack-orlando-browser";
import { bindExitOverlay, pulseExitOverlay } from "./exit-overlay";
import { toggleFullscreen } from "./fullscreen";
import { bindSlotNameInput, syncSlotNameUi } from "./slot-name";

const TOUCH_TOOLS = new Set<TouchTool>(["coat", "look", "take", "hit", "shoot"]);

/** Active mount for the touch palette; replaced on remount. */
let touchTarget: PlayerHandle | null = null;

export function isTouchscreen(): boolean {
  return window.matchMedia("(hover: none) and (pointer: coarse)").matches;
}

export function bindPlayUi(): void {
  bindDropZone();
  bindModal("how-to-play-btn", "how-to-play-modal");
  bindModal("shortcuts-btn", "shortcuts-modal");
  // JO_GAME_DIR only exists for the local dev server, not a hosted build.
  if (!import.meta.env.PROD) {
    const howDev = document.getElementById("how-to-play-dev");
    if (howDev) howDev.hidden = false;
  }
  if (isTouchscreen()) {
    document.body.classList.add("touchscreen");
    bindTouchControls();
  }
}

/** Point the (already bound) touch controls at a mounted player. */
export function bindTouchPlayer(player: PlayerHandle): void {
  const screen = document.getElementById("screen");
  if (screen instanceof HTMLCanvasElement) bindExitOverlay(screen, player);
  enableFullscreenButton();
  if (!isTouchscreen()) return;
  touchTarget = player;
  bindSlotNameInput(player);
  player.onTouchUi((ui) => {
    if (touchTarget !== player) return;
    syncSlotNameUi(ui);
    syncCoatButton(ui);
    syncToolAvailability(ui);
  });
}

/** Fullscreen stays grayed out until the engine has a live mount. */
function enableFullscreenButton(): void {
  const btn = document.querySelector('.tool-toggle[data-touch-action="fullscreen"]');
  if (btn instanceof HTMLButtonElement) btn.disabled = false;
}

function bindTouchControls(): void {
  const buttons = [...document.querySelectorAll(".tool-toggle")].filter(
    (el): el is HTMLButtonElement => el instanceof HTMLButtonElement,
  );
  const stage = document.getElementById("stage");

  let lastCoatToggleMs = 0;
  for (const button of buttons) {
    button.addEventListener("click", () => {
      button.blur();
      const action = button.dataset.touchAction;
      if (action === "exit") {
        pulseExitOverlay();
        return;
      }
      if (action === "fullscreen" && stage) {
        void toggleFullscreen(stage);
        return;
      }
      if (action === "map") {
        touchTarget?.toggleMiniMap();
        return;
      }
      if (!touchTarget) return;
      const raw = button.dataset.touchTool;
      if (!raw || !TOUCH_TOOLS.has(raw as TouchTool)) return;
      const tool = raw as TouchTool;
      // Coat toggles from game state; debounce so a ghost second click cannot close it.
      if (tool === "coat") {
        const now = performance.now();
        if (now - lastCoatToggleMs < 400) return;
        lastCoatToggleMs = now;
        touchTarget.setTouchTool("coat");
        return;
      }
      const wasPressed = button.getAttribute("aria-pressed") === "true";
      if (wasPressed) {
        setPressed(buttons, "none");
        touchTarget.setTouchTool("none");
        return;
      }
      setPressed(buttons, tool);
      touchTarget.setTouchTool(tool);
    });
  }
}

function setPressed(buttons: HTMLButtonElement[], tool: TouchTool | "none"): void {
  for (const button of buttons) {
    const id = button.dataset.touchTool;
    if (!id) continue;
    button.setAttribute("aria-pressed", id === tool ? "true" : "false");
  }
}

function syncCoatButton(ui: { held: boolean; coatOpen: boolean }): void {
  const buttons = [...document.querySelectorAll(".tool-toggle")].filter(
    (el): el is HTMLButtonElement => el instanceof HTMLButtonElement,
  );
  const coatBtn = buttons.find((b) => b.dataset.touchTool === "coat");
  if (!coatBtn) return;
  if (ui.held || ui.coatOpen) {
    setPressed(buttons, "coat");
    return;
  }
  // Aria only when the bar/coat closes itself — do not call setTouchTool("none"),
  // which would toggleCoat and can race with an open that just started.
  if (coatBtn.getAttribute("aria-pressed") === "true") {
    const verbOn = buttons.some(
      (b) => b !== coatBtn && b.dataset.touchTool && b.getAttribute("aria-pressed") === "true",
    );
    if (!verbOn) setPressed(buttons, "none");
  }
}

/** Gray out map / Colt when the scene has no map or GUN is off. */
function syncToolAvailability(ui: { mapAvailable: boolean; gun: boolean }): void {
  const buttons = [...document.querySelectorAll(".tool-toggle")].filter(
    (el): el is HTMLButtonElement => el instanceof HTMLButtonElement,
  );
  const mapBtn = buttons.find((b) => b.dataset.touchAction === "map");
  const shootBtn = buttons.find((b) => b.dataset.touchTool === "shoot");
  if (mapBtn) mapBtn.disabled = !ui.mapAvailable;
  if (!shootBtn) return;
  const shootWasOn = shootBtn.getAttribute("aria-pressed") === "true";
  shootBtn.disabled = !ui.gun;
  if (ui.gun || !shootWasOn) return;
  setPressed(buttons, "none");
  touchTarget?.setTouchTool("none");
}

function bindDropZone(): void {
  const zone = document.getElementById("drop-zone");
  const input = document.getElementById("zip");
  if (!(zone instanceof HTMLElement) || !(input instanceof HTMLInputElement)) return;

  const openPicker = (): void => {
    input.click();
  };

  zone.addEventListener("click", () => {
    openPicker();
  });
  zone.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    openPicker();
  });

  for (const type of ["dragenter", "dragover"] as const) {
    zone.addEventListener(type, (event) => {
      event.preventDefault();
      zone.classList.add("dragover");
    });
  }

  for (const type of ["dragleave", "drop"] as const) {
    zone.addEventListener(type, (event) => {
      event.preventDefault();
      zone.classList.remove("dragover");
    });
  }

  zone.addEventListener("drop", (event) => {
    const file = event.dataTransfer?.files?.[0];
    if (!file) return;
    assignZipFile(input, file);
  });
}

function assignZipFile(input: HTMLInputElement, file: File): void {
  if (!file.name.toLowerCase().endsWith(".zip")) return;
  const transfer = new DataTransfer();
  transfer.items.add(file);
  input.files = transfer.files;
  input.dispatchEvent(new Event("change", { bubbles: true }));
}

function bindModal(openBtnId: string, backdropId: string): void {
  const backdrop = document.getElementById(backdropId);
  const openBtn = document.getElementById(openBtnId);
  if (!(backdrop instanceof HTMLElement) || !(openBtn instanceof HTMLElement)) return;

  const open = (): void => {
    backdrop.classList.add("open");
    backdrop.setAttribute("aria-hidden", "false");
    const closeBtn = backdrop.querySelector<HTMLElement>("[data-close-modal]");
    closeBtn?.focus();
  };

  const close = (): void => {
    if (backdrop.contains(document.activeElement)) {
      openBtn.focus();
    }
    backdrop.classList.remove("open");
    backdrop.setAttribute("aria-hidden", "true");
  };

  openBtn.addEventListener("click", open);
  backdrop.querySelectorAll("[data-close-modal]").forEach((btn) => {
    btn.addEventListener("click", close);
  });
  backdrop.addEventListener("click", (event) => {
    if (event.target === backdrop) close();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && backdrop.classList.contains("open")) close();
  });
}
