// F toggles the browser's fullscreen on #stage.
//
// The canvas buffer stays 640x480. While the stage is the fullscreen element,
// its CSS box becomes the largest rectangle of that aspect that fits the
// screen, so a click still lands on the same game pixel. The stage background
// is the bar on either side. A second F leaves fullscreen: the :fullscreen
// rules drop off and the page's own canvas size shows again.
//
// On mobile, enter tries screen.orientation.lock("landscape"). Android accepts
// it in fullscreen. When the lock is refused (iOS) and the stage is still
// portrait, the stage gets .fs-portrait-fallback: .fs-play (canvas + tool rails)
// is laid out for the swapped viewport and CSS-rotated 90deg so the game reads
// as landscape. Side chrome stays symmetric so the canvas center is the rotate
// origin; clientToScreenOn undoes that rotate for pointer hits.
//
// On a touchscreen, the eight tool buttons move into left/right rails beside
// the canvas for the duration of fullscreen, then return to .tool-palette.
//
// A short Esc stays with the game. Holding Esc leaves fullscreen. The browser
// owns that hold. Firefox and Safari take it from requestFullscreen's
// keyboardLock option. Chrome and Edge take it from keyboard.lock once
// fullscreen is up; a rejected option still enters on the plain request.
// Brave hides navigator.keyboard while its fingerprinting protection blocks
// the keyboard API, so that call never runs and a short Esc still leaves.
// Safari leaves on a short Esc unless the page cancels the key, so Esc is
// cancelled while the stage is fullscreen. That listener runs on the way
// down: a slot description stops the key later, and the cancel has to land
// first.
//
// A bare F is required. Repeat and Ctrl/Alt/Shift/Meta stay with the browser,
// and F typed into the ZIP field does not toggle.

import { containDisplay } from "jack-orlando-re/core";

const FIT_W = "--fs-w";
const FIT_H = "--fs-h";
const FIT_RENDER = "--fs-render";
const PORTRAIT_FALLBACK = "fs-portrait-fallback";
/** Matches .tool-toggle width; left and right rails stay equal so rotate is centered. */
const TOOL_RAIL_W = 66;
const TOOL_RAIL_GAP = 12;

export function bindFullscreen(stage: HTMLElement, canvas: HTMLCanvasElement): () => void {
  const win = stage.ownerDocument.defaultView ?? window;
  const doc = stage.ownerDocument;

  const layout = (): void => {
    if (doc.fullscreenElement !== stage) return;
    syncPortraitFallback(stage);
    if (stage.clientWidth < 2 || stage.clientHeight < 2) return;
    const portrait = stage.classList.contains(PORTRAIT_FALLBACK);
    const touchRails = doc.body.classList.contains("touchscreen");
    const side = touchRails ? 2 * (TOOL_RAIL_W + TOOL_RAIL_GAP) : 0;
    const availW = (portrait ? stage.clientHeight : stage.clientWidth) - side;
    const availH = portrait ? stage.clientWidth : stage.clientHeight;
    const fitted = containDisplay({
      logicalWidth: canvas.width || 640,
      logicalHeight: canvas.height || 480,
      availCssWidth: Math.max(1, availW),
      availCssHeight: Math.max(1, availH),
      dpr: win.devicePixelRatio || 1,
    });
    // Vars live on the stack (or the canvas) so the exit overlay shares the size.
    const box = canvas.closest(".game-stack") ?? canvas;
    if (box instanceof HTMLElement) {
      box.style.setProperty(FIT_W, `${fitted.cssWidth}px`);
      box.style.setProperty(FIT_H, `${fitted.cssHeight}px`);
      box.style.setProperty(FIT_RENDER, fitted.smooth ? "auto" : "pixelated");
    }
  };

  const onKey = (ev: Event): void => {
    const e = ev as KeyboardEvent;
    if (!bareF(e)) return;
    // Same gate as the touch button: grayed out until the engine mounts.
    const fsBtn = doc.querySelector('.tool-toggle[data-touch-action="fullscreen"]');
    if (fsBtn instanceof HTMLButtonElement && fsBtn.disabled) return;
    e.preventDefault();
    void toggleFullscreen(stage);
  };

  // Capture, so the cancel runs before a slot description stops the key.
  const onEscape = (ev: Event): void => {
    const e = ev as KeyboardEvent;
    if (!bareEscape(e) || doc.fullscreenElement !== stage) return;
    e.preventDefault();
  };

  const onFullscreen = (): void => {
    const active = doc.fullscreenElement === stage;
    if (!active) {
      releaseEscape(doc);
      unlockLandscape(win);
      stage.classList.remove(PORTRAIT_FALLBACK);
    } else {
      void lockLandscape(win);
    }
    placeFsTools(stage, active);
    layout();
    win.requestAnimationFrame(layout);
  };

  const unwatch = watchResolution(win, layout);
  win.addEventListener("keydown", onEscape, true);
  win.addEventListener("keyup", onEscape, true);
  win.addEventListener("keydown", onKey);
  win.addEventListener("resize", layout);
  win.addEventListener("orientationchange", layout);
  doc.addEventListener("fullscreenchange", onFullscreen);
  const orientation = win.screen?.orientation;
  orientation?.addEventListener?.("change", layout);

  return () => {
    unwatch();
    releaseEscape(doc);
    unlockLandscape(win);
    placeFsTools(stage, false);
    stage.classList.remove(PORTRAIT_FALLBACK);
    win.removeEventListener("keydown", onEscape, true);
    win.removeEventListener("keyup", onEscape, true);
    win.removeEventListener("keydown", onKey);
    win.removeEventListener("resize", layout);
    win.removeEventListener("orientationchange", layout);
    doc.removeEventListener("fullscreenchange", onFullscreen);
    orientation?.removeEventListener?.("change", layout);
  };
}

function bareF(e: KeyboardEvent): boolean {
  if (e.code !== "KeyF" || e.repeat) return false;
  if (e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return false;
  const t = e.target;
  if (!(t instanceof HTMLElement)) return true;
  return !t.isContentEditable && t.closest("input, textarea, select") === null;
}

function bareEscape(e: KeyboardEvent): boolean {
  return e.key === "Escape" && !e.ctrlKey && !e.altKey && !e.metaKey && !e.shiftKey;
}

/** Toggle browser fullscreen on the stage (also used by the touch F button). */
export async function toggleFullscreen(stage: HTMLElement): Promise<void> {
  const doc = stage.ownerDocument;
  try {
    if (doc.fullscreenElement) await doc.exitFullscreen();
    else await enterFullscreen(stage);
  } catch {
    // The browser refused (no user gesture, or fullscreen blocked). The page stays as it is.
  }
}

// keyboardLock is the Firefox and Safari path. Where the browser rejects that
// option, the plain request still enters. keyboard.lock is the Chrome path,
// and it has to follow a fullscreen that is already up.
async function enterFullscreen(stage: HTMLElement): Promise<void> {
  const doc = stage.ownerDocument;
  const win = doc.defaultView ?? window;
  try {
    await requestStageFullscreen(stage, { keyboardLock: "browser" });
  } catch {
    if (doc.fullscreenElement !== stage) await requestStageFullscreen(stage);
  }
  if (doc.fullscreenElement === stage) {
    await holdEscape(doc);
    await lockLandscape(win);
    syncPortraitFallback(stage);
    placeFsTools(stage, true);
  }
}

interface StageFullscreenOptions {
  keyboardLock?: "browser";
}

function requestStageFullscreen(stage: HTMLElement, options?: StageFullscreenOptions): Promise<void> {
  const request = stage.requestFullscreen as (this: HTMLElement, options?: StageFullscreenOptions) => Promise<void>;
  return request.call(stage, options);
}

interface EscapeKeyboard {
  lock(codes?: string[]): Promise<void>;
  unlock(): void;
}

function escapeKeyboard(doc: Document): EscapeKeyboard | null {
  const view = doc.defaultView as (Window & { navigator: Navigator & { keyboard?: EscapeKeyboard } }) | null;
  const keyboard = view?.navigator.keyboard;
  if (typeof keyboard?.lock !== "function" || typeof keyboard.unlock !== "function") return null;
  return keyboard;
}

async function holdEscape(doc: Document): Promise<void> {
  const keyboard = escapeKeyboard(doc);
  if (!keyboard) return;
  try {
    await keyboard.lock(["Escape"]);
  } catch {
    // The browser refused the lock. A short Esc still leaves fullscreen there.
  }
}

function releaseEscape(doc: Document): void {
  escapeKeyboard(doc)?.unlock();
}

async function lockLandscape(win: Window): Promise<boolean> {
  const orientation = win.screen?.orientation as ScreenOrientation | undefined;
  if (typeof orientation?.lock !== "function") return false;
  if (orientation.type.startsWith("landscape")) return true;
  try {
    await orientation.lock("landscape");
    return true;
  } catch {
    // Already locked, or the browser refuses (common on iOS).
    return orientation.type.startsWith("landscape");
  }
}

function unlockLandscape(win: Window): void {
  const orientation = win.screen?.orientation as ScreenOrientation | undefined;
  try {
    orientation?.unlock?.();
  } catch {
    // unlock can throw when nothing was locked.
  }
}

/** CSS rotate fallback when the OS still shows a tall stage after fullscreen. */
function syncPortraitFallback(stage: HTMLElement): void {
  const doc = stage.ownerDocument;
  if (doc.fullscreenElement !== stage) {
    stage.classList.remove(PORTRAIT_FALLBACK);
    return;
  }
  if (stage.clientWidth > 0 && stage.clientWidth < stage.clientHeight) {
    stage.classList.add(PORTRAIT_FALLBACK);
  } else {
    stage.classList.remove(PORTRAIT_FALLBACK);
  }
}

/** Move the touch palette into left/right rails beside the canvas, or restore it. */
function placeFsTools(stage: HTMLElement, inFullscreen: boolean): void {
  const doc = stage.ownerDocument;
  if (!doc.body.classList.contains("touchscreen")) return;
  const palette = doc.querySelector(".tool-palette");
  const left = stage.querySelector(".fs-tool-rail--left");
  const right = stage.querySelector(".fs-tool-rail--right");
  if (!(palette instanceof HTMLElement) || !(left instanceof HTMLElement) || !(right instanceof HTMLElement)) {
    return;
  }

  const buttons = [...doc.querySelectorAll(".tool-toggle")].filter(
    (el): el is HTMLButtonElement => el instanceof HTMLButtonElement,
  );
  if (inFullscreen) {
    for (const btn of buttons) {
      (btn.dataset.fsSide === "right" ? right : left).appendChild(btn);
    }
    left.setAttribute("aria-hidden", "false");
    right.setAttribute("aria-hidden", "false");
    return;
  }

  const leftBtns = buttons.filter((b) => b.dataset.fsSide === "left");
  const rightBtns = buttons.filter((b) => b.dataset.fsSide === "right");
  for (const btn of [...leftBtns, ...rightBtns]) palette.appendChild(btn);
  left.setAttribute("aria-hidden", "true");
  right.setAttribute("aria-hidden", "true");
}

function watchResolution(win: Window, apply: () => void): () => void {
  let mq = win.matchMedia(`(resolution: ${win.devicePixelRatio}dppx)`);
  const onChange = (): void => {
    apply();
    mq.removeEventListener("change", onChange);
    mq = win.matchMedia(`(resolution: ${win.devicePixelRatio}dppx)`);
    mq.addEventListener("change", onChange);
  };
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}
