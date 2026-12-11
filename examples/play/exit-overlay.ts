// DOM overlay that paints exit-area triangles over the game canvas.
// pointer-events: none so clicks still reach the game.
// A button press runs three fade-in/out pulses, then clears.

import type { ExitAreasFrame, PlayerHandle } from "jack-orlando-browser";

const SCREEN_W = 640;
const SCREEN_H = 480;

/** Warm orange-tan (opaque on the mask; alpha applied once when blitting). */
const FILL_RGB = "rgb(212, 163, 115)";
const FILL_ALPHA = 0.45;
/** Soft outer halo (px). */
const GLOW_BLUR = 8;
/** Mild blur on the body so the silhouette is not a hard cut. */
const EDGE_BLUR = 2.5;
/** Full fade-in/out cycles after one button press. */
const PULSE_COUNT = 3;
/** Duration of one pulse (ms). */
const PULSE_MS = 750;

let player: PlayerHandle | null = null;
let overlay: HTMLCanvasElement | null = null;
let ctx: CanvasRenderingContext2D | null = null;
/** Opaque union mask; drawn onto the overlay with a single alpha. */
let mask: HTMLCanvasElement | null = null;
let maskCtx: CanvasRenderingContext2D | null = null;
let raf = 0;
let pulseStart = 0;
let pulseUntil = 0;

/** Create the overlay canvas beside #screen and bind the draw loop to a player. */
export function bindExitOverlay(screen: HTMLCanvasElement, handle: PlayerHandle): void {
  player = handle;
  const stack = ensureStack(screen);
  overlay = stack.querySelector("#exit-overlay");
  if (!(overlay instanceof HTMLCanvasElement)) {
    overlay = document.createElement("canvas");
    overlay.id = "exit-overlay";
    overlay.width = SCREEN_W;
    overlay.height = SCREEN_H;
    overlay.setAttribute("aria-hidden", "true");
    stack.appendChild(overlay);
  }
  ctx = overlay.getContext("2d");
  if (!mask) {
    mask = document.createElement("canvas");
    mask.width = SCREEN_W;
    mask.height = SCREEN_H;
    maskCtx = mask.getContext("2d");
  }
}

/** Run three highlight pulses. A press during a run restarts from the first pulse. */
export function pulseExitOverlay(): void {
  if (!overlay) return;
  pulseStart = performance.now();
  pulseUntil = pulseStart + PULSE_COUNT * PULSE_MS;
  overlay.classList.add("is-on");
  startLoop();
}

function ensureStack(screen: HTMLCanvasElement): HTMLElement {
  const parent = screen.parentElement;
  if (parent?.classList.contains("game-stack")) return parent;
  const stack = document.createElement("div");
  stack.className = "game-stack";
  parent?.insertBefore(stack, screen);
  stack.appendChild(screen);
  return stack;
}

function startLoop(): void {
  stopLoop();
  const tick = (now: number): void => {
    raf = requestAnimationFrame(tick);
    const strength = pulseStrength(now);
    if (strength <= 0 && now >= pulseUntil) {
      finishPulse();
      return;
    }
    paint(player?.exitAreas() ?? null, strength);
  };
  raf = requestAnimationFrame(tick);
}

function stopLoop(): void {
  if (raf) cancelAnimationFrame(raf);
  raf = 0;
}

function finishPulse(): void {
  stopLoop();
  clear();
  overlay?.classList.remove("is-on");
  pulseStart = 0;
  pulseUntil = 0;
}

/** 0..1 envelope: three sine humps, one per pulse. */
function pulseStrength(now: number): number {
  if (pulseUntil <= 0 || now < pulseStart) return 0;
  if (now >= pulseUntil) return 0;
  const phase = ((now - pulseStart) / PULSE_MS) % 1;
  return Math.sin(phase * Math.PI);
}

function clear(): void {
  if (!ctx || !overlay) return;
  ctx.filter = "none";
  ctx.globalAlpha = 1;
  ctx.clearRect(0, 0, overlay.width, overlay.height);
}

function paint(frame: ExitAreasFrame | null, strength: number): void {
  if (!ctx || !overlay || !mask || !maskCtx) return;
  clear();
  if (strength <= 0 || !frame || frame.areas.length === 0) return;
  const { scrollX } = frame;
  // Opaque union on the mask: overlaps stay one solid cover, not holes or double alpha.
  maskCtx.clearRect(0, 0, mask.width, mask.height);
  maskCtx.fillStyle = FILL_RGB;
  for (const area of frame.areas) {
    for (const t of area.triangles) {
      if (t.length < 6) continue;
      maskCtx.beginPath();
      maskCtx.moveTo(t[0] - scrollX, t[1]);
      maskCtx.lineTo(t[2] - scrollX, t[3]);
      maskCtx.lineTo(t[4] - scrollX, t[5]);
      maskCtx.closePath();
      maskCtx.fill();
    }
  }
  const alpha = FILL_ALPHA * strength;
  // Soft outer glow, then a lightly blurred body (no hard edge).
  ctx.filter = `blur(${GLOW_BLUR}px)`;
  ctx.globalAlpha = alpha * 0.5;
  ctx.drawImage(mask, 0, 0);
  ctx.filter = `blur(${EDGE_BLUR}px)`;
  ctx.globalAlpha = alpha;
  ctx.drawImage(mask, 0, 0);
  ctx.filter = "none";
  ctx.globalAlpha = 1;
}
