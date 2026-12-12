// Browser play session. The engine has no DOM: this module feeds it files, time, the mouse and the
// keyboard, and draws what it returns. The page supplies the files and the status line.
import { gameVolumeToLevel, Mixer, MUSIC_CHANNEL, MusicPlayer, WebAudioBackend } from "jack-orlando-re/audio";
import { attachDisplay, clientToScreenOn, EngineLoop, runLoop, type FrameInfo } from "jack-orlando-re/core";
import { drawCursor } from "jack-orlando-re/cursor";
import { GuiWindow, HAND_TIP } from "jack-orlando-re/gui";
import {
  buildWaitScreen,
  ClickSkip,
  fetchLogos,
  IntroEscape,
  introAvxExists,
  LaunchSequence,
  markIntroShown,
  openIntro,
  readStartupOptions,
  StripeWipe,
  type StartupOptions,
} from "jack-orlando-re/launcher";
import {
  fetchMainMenuAssets,
  MainMenu,
  MENU_MUSIC,
  type MainMenuAssets,
  type MainMenuEvent,
} from "jack-orlando-re/mainmenu";
import { bindPause, browserStorage, readPauseOnBlur, type PauseBinding } from "jack-orlando-re/pause";
import {
  detectEdition,
  detectLanguage,
  drawOverlays,
  exitHighlightAreas,
  guiTexts,
  mainMenuTexts,
  PlayGame,
  resolveStartScene,
  startDetectionLines,
  startTexts,
  waitText,
  type ExitHighlightArea,
  type GameEdition,
  type GameFiles,
  type LanguageCode,
  type PlayInput,
} from "jack-orlando-re/play";
import {
  blitCopy,
  createSurface,
  presentRgba,
  SCREEN_H,
  SCREEN_W,
  windowToRgba,
  type Surface16,
} from "jack-orlando-re/render";
import { BrowserFilePicker, IDB_SLOTS, IdbStore, SaveManager, windowPickerEnv } from "jack-orlando-re/save";
import { ConfigStore, type GameConfig } from "jack-orlando-re/settings";
import {
  Disposables,
  GameFlow,
  loadStartAssets,
  MenuMusic,
  StartScreen,
  StartStore,
  type FlowCommand,
  type FlowEvent,
  type IntroFrom,
  type StartAction,
  type StartAssets,
} from "jack-orlando-re/start";
import { WebAudioMovieSink, type MoviePlayer } from "jack-orlando-re/video";
import { holdSlotKey } from "./slot-key";
import {
  TouchInput,
  TOUCH_VERB,
  inventoryOccupiedAt,
  touchTapClosesInventory,
  touchTapCombinesInventory,
  touchTapConfirmsOk,
  type TouchTool,
} from "./touch-input";

export type { TouchTool } from "./touch-input";

export interface MountOptions {
  canvas: HTMLCanvasElement;
  files: GameFiles;
  onStatus?: (text: string) => void;
  /**
   * Coarse pointer / no mouse: hide the start-screen fullscreen hint, hide the
   * in-game pointer cursor, and expose setTouchTool / confirmTouch on the handle.
   */
  touchscreen?: boolean;
  /** Default true. false matches ?mute=1: no WebAudioBackend. */
  audio?: boolean;
  /** Skip the start screen and launch this scene. Replaces ?scene= / ?start=1. */
  direct?: { scene: string };
  /** Logos and intro. When omitted, same result as readStartupOptions("", localStorage). Does not read location.search. */
  startup?: StartupOptions;
  /** Mode overrides. When a field is omitted, use the stored StartStore / pause value, not the URL. */
  saves?: "files" | "slots";
  easy?: boolean;
  inventory?: "coat" | "bar";
  pauseOnBlur?: boolean;
  /** Partial GameConfig overlay. When omitted, ConfigStore.load() alone (no URL). */
  settings?: Partial<GameConfig>;
  vars?: Record<string, number>;
  talkTicks?: number;
  /** Default true. false matches ?dialogs=0. */
  dialogs?: boolean;
  /**
   * "contain" sizes the canvas to the window and keeps the 640×480 aspect.
   * The page background shows in the bars. Omit it for the dev-page fit.
   */
  fit?: "contain";
  /**
   * Main-menu Exit would return to the start screen. When set, that screen is
   * not shown: the host ends the process instead. The closing animation still plays.
   */
  onQuit?: () => void;
}

/** Scene exit triangles for a highlight overlay (scene coordinates + scroll). */
export interface ExitAreasFrame {
  scrollX: number;
  areas: ExitHighlightArea[];
}

export interface PlayerHandle {
  /** Removes the loop, closes audio, and drops every listener this mount added. */
  stop(): Promise<void>;
  /** Touch palette tool. No-op when `touchscreen` was not set. */
  setTouchTool(tool: TouchTool): void;
  /** Touch Ok: left-click at the virtual cursor. No-op without touchscreen. */
  confirmTouch(): void;
  /** Touch M: open or close the night mini map. No-op without touchscreen. */
  toggleMiniMap(): void;
  /**
   * Enabled exit areas of the current scene (LEWO, PRAWO, TO_IN, …), or null when
   * the scene view is not showing. Triangles are in scene coordinates.
   */
  exitAreas(): ExitAreasFrame | null;
  /** Fires when the virtual cursor becomes usable (animating over a reaction). */
  onTouchUsable(cb: (usable: boolean) => void): void;
  /** Fires when coat / held / mode / talking / map / gun / slot edit change (for syncing the palette). */
  onTouchUi(
    cb: (ui: {
      usable: boolean;
      mode: number;
      coatOpen: boolean;
      held: boolean;
      talking: boolean;
      cursorHidden: boolean;
      mapAvailable: boolean;
      gun: boolean;
      slotSaveOpen: boolean;
      editingSlot: number;
      editText: string | null;
    }) => void,
  ): void;
  /** Inject a key into the running game (slot name field on touch). */
  keyDown(key: string, repeat?: boolean): boolean;
}

/** Fetch game files from `baseUrl`. A text/html body counts as missing, the same way a dev server's fallback page does. */
export function httpGameFiles(baseUrl: string): GameFiles {
  const base = baseUrl.replace(/\/+$/, "");
  const url = (rel: string): string => {
    const path = rel.replace(/\\/g, "/").replace(/^\/+/, "");
    return base === "" ? path : `${base}/${path}`;
  };
  return {
    async read(rel) {
      const res = await fetch(url(rel));
      if (!res.ok || isHtml(res)) throw new Error(`${rel}: HTTP ${res.status}`);
      return new Uint8Array(await res.arrayBuffer());
    },
    async exists(rel) {
      const res = await fetch(url(rel), { method: "HEAD" });
      return res.ok && !isHtml(res);
    },
  };
}

function isHtml(res: Response): boolean {
  return (res.headers.get("content-type") ?? "").includes("text/html");
}

/**
 * Starts a play session on `options.canvas` and returns immediately.
 * Missing files and start-screen failures are reported through `onStatus`.
 */
export function mountPlayer(options: MountOptions): PlayerHandle {
  const canvas = options.canvas;
  const files = options.files;
  canvas.width = SCREEN_W;
  canvas.height = SCREEN_H;
  const ctx2d = canvas.getContext("2d");
  if (!ctx2d) throw new Error("canvas 2d context is unavailable");
  const ctx: CanvasRenderingContext2D = ctx2d;
  let detachDisplay = attachDisplay(canvas, options.fit === "contain" ? { fit: "contain" } : {});
  canvas.style.cursor = "none";
  // Touch: keep finger pans on the canvas from scrolling the page (virtual-cursor drag).
  if (options.touchscreen) canvas.style.touchAction = "none";
  const image = ctx.createImageData(SCREEN_W, SCREEN_H);

  let backend: WebAudioBackend | null = null;
  let game: PlayGame | null = null;
  let startingGen = -1;
  const session = new Disposables();
  let generation = 0;
  // Drawn hand tip under GUI hits; touchscreen has no hand sprite — finger centre is the hit.
  GuiWindow.tipShift = options.touchscreen ? { dx: 0, dy: 0 } : HAND_TIP;
  let startScreen: StartScreen | null = null;
  let startAssets: StartAssets | null = null;
  let pause: PauseBinding | null = null;
  let launchFx: LaunchSequence | null = null;
  const flow = new GameFlow();
  let menu: MainMenu | null = null;
  let menuAssets: MainMenuAssets | null = null;
  let menuMusic: MenuMusic | null = null;
  let menuMixer: Mixer | null = null;
  let intro: { player: MoviePlayer; clockMs: number; esc: IntroEscape } | null = null;
  let preparedIntro: MoviePlayer | null = null;
  let introFrame: Surface16 | null = null;
  let wipeFx: { wipe: StripeWipe; surface: Surface16 } | null = null;
  let lastScreen: Surface16 | undefined;
  let preparedGame: PlayGame | null = null;
  let openLoadPending = false;
  let languageReady: Promise<LanguageCode> | null = null;
  let editionReady: Promise<GameEdition> | null = null;
  let demoCached = false;
  let introReady: Promise<boolean> | null = null;
  const startStore = new StartStore();
  const configStore = new ConfigStore();
  const filmClick = new ClickSkip();
  const introClick = new ClickSkip();
  let leftCtrl = false;
  const input: PlayInput = {
    x: 320,
    y: 240,
    pressed: false,
    down: false,
    inWindow: false,
    escape: false,
  };
  const touch = options.touchscreen ? new TouchInput() : null;
  let fingerX = 320;
  let fingerY = 240;
  let touchHeld = false;
  /** Stroke began with inventory open and an item held — tap-up may close like the coat button. */
  let touchCloseInvStroke = false;
  /** Stroke began while the virtual drag layer swallowed taps — tap-up may fire Ok. */
  let touchOkStroke = false;
  let lastTouchUsable: boolean | null = null;
  let lastTouchUiKey = "";
  let touchUsableCb: ((usable: boolean) => void) | null = null;
  let touchUiCb:
    | ((ui: {
        usable: boolean;
        mode: number;
        coatOpen: boolean;
        held: boolean;
        talking: boolean;
        cursorHidden: boolean;
        mapAvailable: boolean;
        gun: boolean;
        slotSaveOpen: boolean;
        editingSlot: number;
        editText: string | null;
      }) => void)
    | null = null;
  let stopped = false;
  let stopping: Promise<void> | null = null;
  const offs: Array<() => void> = [];

  function listen(
    target: EventTarget,
    type: string,
    handler: (ev: Event) => void,
    options?: boolean | AddEventListenerOptions,
  ): void {
    target.addEventListener(type, handler, options);
    offs.push(() => target.removeEventListener(type, handler, options));
  }

  function setInfo(text: string): void {
    options.onStatus?.(text);
  }

  function startupNow(): StartupOptions {
    return options.startup ?? readStartupOptions("", browserStorage());
  }

  function loadSettings(): GameConfig {
    const s = configStore.load();
    const patch = options.settings;
    if (!patch) return s;
    const defined: Record<string, number> = {};
    for (const key of Object.keys(patch) as (keyof GameConfig)[]) {
      const value = patch[key];
      if (value !== undefined) defined[key] = value;
    }
    return Object.assign(s, defined);
  }

  function saveMode(): "files" | "slots" {
    return options.saves ?? startStore.loadModes().saves;
  }

  function easyMode(): boolean {
    if (demoCached) return true;
    return options.easy ?? startStore.loadModes().easy;
  }

  function inventoryMode(): "coat" | "bar" {
    return options.inventory ?? startStore.loadModes().inventory;
  }

  function ensureLanguage(): Promise<LanguageCode> {
    if (!languageReady) languageReady = detectLanguage(files);
    return languageReady;
  }

  function ensureEdition(): Promise<GameEdition> {
    if (!editionReady) {
      editionReady = detectEdition(files).then((edition) => {
        demoCached = edition === "demo";
        return edition;
      });
    }
    return editionReady;
  }

  function ensureDemo(): Promise<boolean> {
    return ensureEdition().then((edition) => edition === "demo");
  }

  function ensureIntroButton(): Promise<boolean> {
    if (!introReady) introReady = introAvxExists(files);
    return introReady;
  }

  function makeSave(): SaveManager {
    return new SaveManager({
      store: new IdbStore(),
      slots: new IdbStore(IDB_SLOTS),
      picker: new BrowserFilePicker(windowPickerEnv()),
      light: easyMode(),
    });
  }

  const loop: EngineLoop = new EngineLoop({
    update() {
      game?.update();
    },
    frame() {
      if (!game) return;
      if (touch) syncTouch(false);
      const heldEsc = input.escape;
      if (filmClick.take(game.phase === "movie")) input.escape = true;
      game.frame(input);
      input.escape = heldEsc;
      input.pressed = false;
      input.rightPressed = false;
      input.middlePressed = false;
      emitTouchUi();
    },
    render(_alpha: number, info: FrameInfo) {
      if (launchFx) {
        launchFx.advance(info.elapsedMs);
        windowToRgba(launchFx.surface, 0, 0, SCREEN_W, SCREEN_H, image.data);
        ctx.putImageData(image, 0, 0);
        if (launchFx.done) {
          launchFx = null;
          apply(flow.handle({ type: "logosDone" }));
        }
        return;
      }
      if (intro) return renderIntro(info.elapsedMs);
      if (flow.stage === "afterIntro") return;
      if (wipeFx) return renderWipe(info.elapsedMs);
      if (menu) return renderMenu(info.elapsedMs);
      game?.advance(info.elapsedMs);
      if (!game) return;
      if (openLoadPending && game.phase === "playing" && game.openLoadWindow()) openLoadPending = false;
      const view = game.view();
      if (!view) return;
      presentRgba(view.surface, view.scrollX, 0, image.data);
      drawOverlays(image.data, view.overlays);
      if (view.cursor && view.cursorImage && input.inWindow) {
        drawCursor(image.data, view.cursorImage, view.cursor, view.scrollX, 0, 640, 480, view.lensMasks);
      }
      ctx.putImageData(image, 0, 0);
    },
  });

  function screenPos(e: PointerEvent): [number, number] {
    const p = clientToScreenOn(e.clientX, e.clientY, canvas, SCREEN_W, SCREEN_H);
    return [Math.max(0, Math.min(SCREEN_W - 1, p.x)), Math.max(0, Math.min(SCREEN_H - 1, p.y))];
  }

  function menuInput(): MainMenu | null {
    return menu && !intro && !wipeFx && !launchFx && !game && flow.stage !== "afterIntro" ? menu : null;
  }

  function touchModal(): boolean {
    if (!touch) return false;
    if (startScreen || menuInput() || intro || launchFx || wipeFx) return true;
    if (!game) return true;
    const ui = game.touchUi();
    // Coat/bar chrome uses the finger; a held item uses the virtual cursor (even while inventory stays open).
    const inventoryFinger = ui.coatOpen && !ui.held;
    // A spoken line is modal only without a virtual tool — otherwise the item/verb cursor would jump to the finger.
    const talkingFinger = ui.talking && !touch.virtualActive;
    return (
      inventoryFinger ||
      talkingFinger ||
      game.menuOpen ||
      !!game.slotUi ||
      !!game.verbWindow ||
      !!game.miniMap?.isOpen ||
      game.phase !== "playing"
    );
  }

  function syncTouch(downEdge: boolean): void {
    if (!touch) return;
    if (game) {
      const ui = game.touchUi();
      touch.setItemCursor(ui.held);
      // Script lock / answer menu: drop the drag layer; keep the selected tool.
      touch.suspendVirtual = ui.cursorHidden;
    } else {
      touch.suspendVirtual = false;
    }
    touch.apply(input, {
      modal: touchModal(),
      fingerX,
      fingerY,
      pointerDownEdge: downEdge,
      pointerHeld: touchHeld,
    });
  }

  function emitTouchUi(): void {
    if (!touch || !game) return;
    const ui = game.touchUi();
    touch.setItemCursor(ui.held);
    touch.suspendVirtual = ui.cursorHidden;
    // Inventory closed itself while the coat tool was latched: palette is Off, so drop any leftover verb cursor.
    if (!ui.coatOpen && !ui.held && touch.tool === "coat") {
      clearTouchVerb();
    }
    if (ui.usable !== lastTouchUsable) {
      lastTouchUsable = ui.usable;
      touchUsableCb?.(ui.usable);
    }
    const key = `${ui.usable}:${ui.mode}:${ui.coatOpen}:${ui.held}:${ui.talking}:${ui.cursorHidden}:${ui.mapAvailable}:${ui.gun}:${ui.slotSaveOpen}:${ui.editingSlot}:${ui.editText ?? ""}`;
    if (key !== lastTouchUiKey) {
      lastTouchUiKey = key;
      touchUiCb?.(ui);
    }
  }

  /** Palette Off after coat/bar close: no virtual tool and no lingering look/gun/hand cursor. */
  function clearTouchVerb(): void {
    if (!touch) return;
    touch.setTool("none");
    game?.setDebugVerb(0);
  }

  function setTouchTool(tool: TouchTool): void {
    if (!touch || stopped) return;
    const ui = game?.touchUi();
    if (tool === "coat") {
      // Open / close / stow-held comes from live game state (aria can drift after an auto-close).
      // A blocked open (script lock / dialog) is a no-op — keep the current verb tool.
      if (!game?.toggleCoat()) return;
      const after = game.touchUi();
      if (after.coatOpen || after.held) {
        touch.setTool("coat");
      } else {
        // Closing (or stowing) leaves the previous verbMode; without clearing it the gun/look
        // cursor stays on screen while the palette shows Off and follows the finger.
        clearTouchVerb();
      }
      return;
    }
    // Leaving for a verb (or none): close inventory, then drop a held item cursor.
    if (ui?.coatOpen) game?.toggleCoat();
    if (game?.touchUi()?.held) game.stowHeldItem();
    touch.setTool(tool);
    touch.setItemCursor(false);
    if (tool in TOUCH_VERB) game?.setDebugVerb(TOUCH_VERB[tool as keyof typeof TOUCH_VERB]);
    else game?.setDebugVerb(0);
  }

  function pointer(e: PointerEvent): void {
    if (stopped) return;
    const [sx, sy] = screenPos(e);
    fingerX = sx;
    fingerY = sy;
    if (startScreen) {
      onStartActions(startScreen.pointerMove(sx, sy));
      return;
    }
    const m = menuInput();
    if (m) {
      m.pointerMove(sx, sy);
      return;
    }
    if (touch) {
      touch.pointerMove(sx, sy);
      syncTouch(false);
      return;
    }
    input.x = sx;
    input.y = sy;
    input.inWindow = true;
  }

  listen(
    canvas,
    "pointermove",
    (ev) => {
      const e = ev as PointerEvent;
      if (touch && e.cancelable) e.preventDefault();
      pointer(e);
    },
    { passive: false },
  );
  listen(canvas, "pointerenter", (ev) => pointer(ev as PointerEvent));
  listen(canvas, "pointerleave", () => {
    if (!touch?.dragOverlay) input.inWindow = false;
    menuInput()?.pointerLeave();
  });
  listen(
    canvas,
    "pointerdown",
    (ev) => {
      const e = ev as PointerEvent;
      if (e.button !== 0) return;
      if (touch && e.cancelable) e.preventDefault();
      const [sx, sy] = screenPos(e);
      fingerX = sx;
      fingerY = sy;
      if (startScreen) {
        onStartActions(startScreen.pointerDown(sx, sy));
        return;
      }
      if (intro) {
        introClick.press();
        return;
      }
      if (game?.phase === "movie") {
        filmClick.press();
        return;
      }
      if (launchFx) {
        launchFx.skip();
        return;
      }
      const m = menuInput();
      if (m) {
        m.pointerDown(sx, sy);
        return;
      }
      if (touch || game?.menuOpen) {
        try {
          canvas.setPointerCapture(e.pointerId);
        } catch {
          // without capture the drag stops at the canvas edge
        }
      }
      input.ctrl = e.ctrlKey && leftCtrl;
      if (touch) {
        touchHeld = true;
        // Latch before the pick-release: only a later stroke (item already held) may close.
        touchCloseInvStroke = touchTapClosesInventory(game?.touchUi());
        // Only when this stroke's taps would be swallowed by the virtual cursor.
        touchOkStroke = touch.dragOverlay;
        touch.pointerDown(sx, sy);
        const modal = touchModal();
        // Drag overlay swallows taps; when suspended (cursor hidden) the finger clicks.
        const clickNow = modal || !touch.dragOverlay;
        syncTouch(clickNow);
        return;
      }
      pointer(e);
      input.pressed = true;
      input.down = true;
    },
    { passive: false },
  );
  listen(window, "pointerup", (ev) => {
    const e = ev as PointerEvent;
    if (e.button !== 0) return;
    const [sx, sy] = screenPos(e);
    fingerX = sx;
    fingerY = sy;
    if (startScreen) onStartActions(startScreen.pointerUp(sx, sy));
    else menuInput()?.pointerUp(sx, sy);
    if (touch) {
      touch.pointerMove(sx, sy);
      const { dragged } = touch.pointerUp();
      touchHeld = false;
      const closeInv = touchCloseInvStroke && !dragged;
      const okTap = touchOkStroke && !dragged;
      touchCloseInvStroke = false;
      touchOkStroke = false;
      const ui = game?.touchUi();
      // Held item + open inventory: combine when the virtual cursor sits on another item;
      // otherwise a tap closes like the coat button (keeps the item cursor for the scene).
      const overItem = inventoryOccupiedAt(game, touch.x, touch.y);
      if (closeInv && touchTapCombinesInventory(ui, overItem)) touch.confirm();
      else if (closeInv && touchTapClosesInventory(ui, overItem)) setTouchTool("coat");
      // Otherwise a tap with Ok enabled acts like the Ok button (click at the virtual cursor).
      else if (okTap && touchTapConfirmsOk(ui, true)) touch.confirm();
      syncTouch(false);
      return;
    }
    input.down = false;
  });
  listen(window, "pointercancel", () => {
    touchHeld = false;
    touchCloseInvStroke = false;
    touchOkStroke = false;
    touch?.pointerUp();
    Object.assign(input, { down: false, right: false, middle: false });
  });
  listen(canvas, "contextmenu", (e) => e.preventDefault());
  listen(canvas, "mousedown", (ev) => {
    const e = ev as MouseEvent;
    if (startScreen || (e.button !== 1 && e.button !== 2)) return;
    if (e.button === 1) e.preventDefault();
    input.ctrl = e.ctrlKey && leftCtrl;
    if (e.button === 2) Object.assign(input, { right: true, rightPressed: true });
    else Object.assign(input, { middle: true, middlePressed: true });
  });
  listen(window, "mouseup", (ev) => {
    const e = ev as MouseEvent;
    if (e.button === 2) input.right = false;
    else if (e.button === 1) input.middle = false;
  });
  listen(
    canvas,
    "wheel",
    (ev) => {
      const e = ev as WheelEvent;
      if (startScreen || intro || launchFx || game?.phase === "movie") return;
      if (game?.wheel(e.deltaY, e.deltaMode)) e.preventDefault();
    },
    { passive: false },
  );
  listen(canvas, "auxclick", (e) => e.preventDefault());
  // Capture runs before a host's bubble listener. holdSlotKey stops the key
  // while a slot description is being typed.
  listen(
    window,
    "keydown",
    (ev) => {
      const e = ev as KeyboardEvent;
      holdSlotKey(game?.slotUi?.win.editingSlot ?? -1, e);
      if (startScreen) {
        if (!e.repeat && !(e.target instanceof HTMLInputElement)) onStartActions(startScreen.keyDown(e.key));
        return;
      }
      if (e.key === "Escape") {
        if (launchFx) launchFx.skip();
        input.escape = true;
      }
      const m = menuInput();
      if (m) {
        if (!e.repeat && !(e.target instanceof HTMLInputElement) && (e.key === "Enter" || e.key === "Escape")) {
          e.preventDefault();
          m.keyDown(e.key);
        }
        return;
      }
      if (e.code === "ControlLeft") input.ctrl = leftCtrl = true;
      if (e.target instanceof HTMLInputElement) return;
      if (game && !launchFx && game.keyDown(e.key, e.repeat)) {
        e.preventDefault();
        return;
      }
    },
    true,
  );
  listen(
    window,
    "keyup",
    (ev) => {
      const e = ev as KeyboardEvent;
      holdSlotKey(game?.slotUi?.win.editingSlot ?? -1, e);
      if (startScreen) {
        if (!(e.target instanceof HTMLInputElement)) onStartActions(startScreen.keyUp(e.key));
        return;
      }
      if (e.key === "Escape") input.escape = false;
      if (e.code === "ControlLeft") input.ctrl = leftCtrl = false;
      menuInput()?.keyUp(e.key);
      if (!(e.target instanceof HTMLInputElement)) game?.keyUp(e.key);
    },
    true,
  );

  async function buildGame(scene: string, gen: number): Promise<PlayGame> {
    const sound = backend;
    const [lang, demo] = await Promise.all([ensureLanguage(), ensureDemo()]);
    return PlayGame.create(files, {
      start: scene,
      language: lang,
      demo,
      talkTicks: options.talkTicks,
      vars: { ...(options.vars ?? {}) },
      dialogs: options.dialogs !== false,
      backend: sound,
      settings: loadSettings(),
      persistSettings: (cfg) => void configStore.save(cfg),
      easy: easyMode(),
      save: makeSave(),
      saveMode: saveMode(),
      inventory: inventoryMode(),
      touchscreen: options.touchscreen === true,
      onExit: () => {
        if (gen === generation) setTimeout(() => gen === generation && leaveGame(), 0);
      },
      movieSink: sound ? () => new WebAudioMovieSink(sound.ctx, sound.output) : undefined,
    });
  }

  function installGame(created: PlayGame): void {
    game?.audio.silence();
    game = created;
    const sound = backend;
    if (sound) {
      created.audio.stereoFx = sound.stereoFx;
      created.audio.applyConfig(created.settings);
    }
    if (pause?.controller.paused) created.audio.mixer.setPaused(true);
  }

  async function start(scene: string): Promise<void> {
    if (startingGen === generation) return;
    startingGen = generation;
    const gen = generation;
    try {
      const created = await buildGame(scene, gen);
      if (stopped || gen !== generation) {
        created.audio.silence();
        return;
      }
      installGame(created);
    } catch (e) {
      if (gen !== generation) return;
      setInfo(e instanceof Error ? e.message : String(e));
      throw e;
    } finally {
      if (startingGen === gen) startingGen = -1;
    }
  }

  function ensureRuntime(): void {
    if (pause || stopped) return;
    if (options.audio !== false) {
      const b = new WebAudioBackend();
      backend = b;
      void b.unlock().catch(() => undefined);
      if (b.ctx.state !== "running") {
        // Same pointer/key/touch events as WebAudioBackend.unlockOnGesture, held here so stop() can remove them.
        const events = ["pointerdown", "keydown", "touchend"];
        const handler = (): void => {
          void b.unlock().then(
            () => {
              if (b.ctx.state === "running") {
                for (const type of events) window.removeEventListener(type, handler);
              }
            },
            () => undefined,
          );
        };
        for (const type of events) listen(window, type, handler);
      }
      session.add("audio", async () => {
        if (backend === b) backend = null;
        menuMixer = null;
        menuMusic = null;
        if (b.ctx.state !== "closed") await b.ctx.close();
      });
    }
    const binding = bindPause(window, document, loop, {
      pauseOnBlur: options.touchscreen
        ? true
        : (options.pauseOnBlur ?? readPauseOnBlur("", browserStorage())),
      onChange: (paused) => {
        game?.audio.mixer.setPaused(paused);
        menuMixer?.setPaused(paused);
      },
    });
    pause = binding;
    const stopLoop = runLoop(loop);
    session.add("loop", () => {
      stopLoop();
      binding.unbind();
      if (pause === binding) pause = null;
    });
    session.add("game", () => {
      game?.audio.silence();
      game = null;
      resetScreens();
    });
  }

  function resetScreens(): void {
    Object.assign(input, {
      pressed: false,
      down: false,
      escape: false,
      right: false,
      middle: false,
      rightPressed: false,
      middlePressed: false,
      ctrl: false,
    });
    launchFx = null;
    menu = null;
    intro?.player.abort();
    intro = null;
    preparedIntro?.abort();
    preparedIntro = null;
    introFrame = null;
    wipeFx = null;
    lastScreen = undefined;
    preparedGame?.audio.silence();
    preparedGame = null;
  }

  function launch(scene: string): void {
    if (stopped) return;
    generation++;
    hideStartScreen();
    ensureRuntime();
    resetScreens();
    apply(flow.handle({ type: "direct" }));
    void start(scene).catch(() => undefined);
  }

  function apply(cmds: FlowCommand[]): void {
    if (stopped) return;
    for (const c of cmds) {
      switch (c.type) {
        case "showStart":
          if (options.onQuit) {
            options.onQuit();
            void stop();
            break;
          }
          void toStartScreen().catch(() => undefined);
          break;
        case "playLogos":
          void playLogos(generation);
          break;
        case "playIntro":
          void playIntro(c.from, generation);
          break;
        case "markIntroShown":
          markIntroShown(browserStorage());
          break;
        case "prepareIntro":
          void prepareIntro(generation);
          break;
        case "wipe":
          beginWipe();
          break;
        case "openMenu":
          void openMenu(c.previous, generation).catch(() => undefined);
          break;
        case "menuReturnFromIntro":
          menu?.returnFromIntro(introFrame ?? undefined);
          break;
        case "prepareGame":
          void prepareGame(generation);
          break;
        case "enterGame":
          enterGame(c.openLoad);
          break;
      }
    }
  }

  function feed(e: FlowEvent, gen: number): void {
    if (stopped || gen !== generation) return;
    apply(flow.handle(e));
  }

  function copyOf(s: Surface16): Surface16 {
    const out = createSurface(SCREEN_W, SCREEN_H);
    blitCopy(s, 0, 0, Math.min(SCREEN_W, s.width), Math.min(SCREEN_H, s.height), out, 0, 0);
    return out;
  }

  function snapshotGame(g: PlayGame): Surface16 | undefined {
    try {
      const v = g.view();
      if (!v) return undefined;
      const out = createSurface(SCREEN_W, SCREEN_H);
      blitCopy(v.surface, v.scrollX, 0, SCREEN_W, SCREEN_H, out, 0, 0);
      return out;
    } catch {
      return undefined;
    }
  }

  async function ensureStartAssets(): Promise<StartAssets> {
    startAssets ??= await loadStartAssets(files.read);
    return startAssets;
  }

  async function playLogos(gen: number): Promise<void> {
    try {
      const assets = await ensureStartAssets();
      const lang = await ensureLanguage();
      if (stopped || gen !== generation) return;
      const fx = new LaunchSequence(buildWaitScreen(assets.menu, waitText(lang)));
      launchFx = fx;
      try {
        fx.setLogos(await fetchLogos(files.read));
      } catch (e) {
        setInfo(`logos: ${e instanceof Error ? e.message : String(e)}`);
        fx.setLogos(null);
      }
    } catch (e) {
      setInfo(`logos: ${e instanceof Error ? e.message : String(e)}`);
      feed({ type: "logosDone" }, gen);
    }
  }

  async function openIntroPlayer(): Promise<MoviePlayer | null> {
    const s = loadSettings();
    const b = backend;
    return openIntro(files.read, {
      dialogText: s.showText !== 0,
      sound: b ? new WebAudioMovieSink(b.ctx, b.output) : null,
      level: gameVolumeToLevel(s.musicVol),
    });
  }

  async function prepareIntro(gen: number): Promise<void> {
    preparedIntro = null;
    const p = await openIntroPlayer().catch(() => null);
    if (stopped || gen !== generation) return;
    preparedIntro = p;
    feed({ type: "introReady", ok: p !== null }, gen);
  }

  async function playIntro(from: IntroFrom, gen: number): Promise<void> {
    const player = from === "start" ? await openIntroPlayer().catch(() => null) : preparedIntro;
    preparedIntro = null;
    if (stopped || gen !== generation) return;
    if (!player) {
      introFrame = null;
      feed({ type: "introEnded" }, gen);
      return;
    }
    player.start(0);
    intro = { player, clockMs: 0, esc: new IntroEscape() };
  }

  function renderIntro(dtMs: number): void {
    const m = intro;
    if (!m) return;
    m.clockMs += dtMs;
    const s = m.player.step(Math.floor(m.clockMs / 5), m.esc.update(input.escape === true) || introClick.take(true));
    windowToRgba(
      { width: SCREEN_W, height: SCREEN_H, pixels: m.player.screen.pixels },
      0,
      0,
      SCREEN_W,
      SCREEN_H,
      image.data,
    );
    ctx.putImageData(image, 0, 0);
    if (!s.end) return;
    introFrame = copyOf({ width: SCREEN_W, height: SCREEN_H, pixels: m.player.screen.pixels });
    intro = null;
    feed({ type: "introEnded" }, generation);
  }

  function beginWipe(): void {
    const surface = introFrame ? copyOf(introFrame) : createSurface(SCREEN_W, SCREEN_H);
    wipeFx = { wipe: new StripeWipe(surface), surface };
  }

  function renderWipe(dtMs: number): void {
    const w = wipeFx;
    if (!w) return;
    w.wipe.advance(dtMs);
    windowToRgba(w.surface, 0, 0, SCREEN_W, SCREEN_H, image.data);
    ctx.putImageData(image, 0, 0);
    if (w.wipe.done) {
      wipeFx = null;
      feed({ type: "wipeDone" }, generation);
    }
  }

  function menuSound(): MenuMusic | null {
    const b = backend;
    if (!b) return null;
    if (!menuMusic) {
      const mixer = new Mixer(b);
      menuMixer = mixer;
      const player = new MusicPlayer(mixer, { enabled: true });
      menuMusic = new MenuMusic(
        {
          play: (n, bytes) => player.play(n, bytes),
          stop: () => player.stop(),
          setLevel: (l) => mixer.setChannelVolume(MUSIC_CHANNEL, l),
        },
        gameVolumeToLevel,
      );
    }
    return menuMusic;
  }

  async function openMenu(previous: "black" | "lastFrame", gen: number): Promise<void> {
    try {
      if (previous === "lastFrame" && menu) lastScreen = copyOf(menu.frame());
      const from = previous === "lastFrame" ? lastScreen : undefined;
      game?.audio.silence();
      menuAssets ??= await fetchMainMenuAssets(files.read);
      const music = menuSound();
      await music?.preload(MENU_MUSIC, files.read);
      if (stopped || gen !== generation) return;
      game = null;
      preparedGame = null;
      const [lang, introButton] = await Promise.all([ensureLanguage(), ensureIntroButton()]);
      if (stopped || gen !== generation) return;
      menu = new MainMenu(menuAssets, {
        texts: mainMenuTexts(lang),
        sound: music !== null,
        musicVolume: loadSettings().musicVol,
        previous: from,
        introButton,
        touchscreen: options.touchscreen === true,
        onEvent: (e: MainMenuEvent) => {
          if (e.kind === "music") music?.handle(e.command);
          else feed({ type: "menuResult", result: e.result }, generation);
        },
      });
      lastScreen = undefined;
    } catch (e) {
      setInfo(`menu: ${e instanceof Error ? e.message : String(e)}`);
      throw e;
    }
  }

  function renderMenu(dtMs: number): void {
    const m = menu;
    if (!m) return;
    m.advance(dtMs);
    if (m.readyToLeave) feed({ type: "menuReady" }, generation);
    if (m.phase === "done" && m.result === "quit") feed({ type: "menuDone" }, generation);
    if (!menu) return;
    windowToRgba(m.frame(), 0, 0, SCREEN_W, SCREEN_H, image.data);
    ctx.putImageData(image, 0, 0);
  }

  async function prepareGame(gen: number): Promise<void> {
    try {
      const demo = await ensureDemo();
      const start = await resolveStartScene(files, demo);
      if (!start) {
        feed({ type: "gameReady", ok: false }, gen);
        return;
      }
      const created = await buildGame(start, gen);
      if (stopped || gen !== generation) {
        created.audio.silence();
        return;
      }
      preparedGame = created;
      feed({ type: "gameReady", ok: true }, gen);
    } catch (e) {
      setInfo(e instanceof Error ? e.message : String(e));
      feed({ type: "gameReady", ok: false }, gen);
    }
  }

  function enterGame(openLoad: boolean): void {
    const g = preparedGame;
    preparedGame = null;
    menu = null;
    input.escape = false;
    openLoadPending = openLoad;
    if (g) installGame(g);
  }

  function leaveGame(): void {
    if (game) lastScreen = snapshotGame(game);
    apply(flow.handle({ type: "gameExit" }));
  }

  async function toStartScreen(): Promise<void> {
    generation++;
    for (const e of await session.dispose()) console.warn("stopEngine:", e);
    await showStartScreen();
  }

  function onStartActions(actions: StartAction[]): void {
    for (const a of actions) {
      if (a.type === "start") begin(startupNow());
      else if (a.key === "pauseOnBlur") startStore.savePauseOnBlur(a.state.pauseOnBlur);
      else startStore.saveModes(a.state.modes);
    }
  }

  function begin(opts: StartupOptions): void {
    if (stopped) return;
    generation++;
    hideStartScreen();
    ensureRuntime();
    resetScreens();
    apply(flow.handle({ type: "begin", logos: opts.logos, intro: opts.intro }));
  }

  let startFrame = 0;
  const startSurface = createSurface(SCREEN_W, SCREEN_H);

  function drawStartScreen(): void {
    if (!startScreen || stopped) return;
    startScreen.draw(startSurface);
    windowToRgba(startSurface, 0, 0, SCREEN_W, SCREEN_H, image.data);
    ctx.putImageData(image, 0, 0);
    startFrame = requestAnimationFrame(drawStartScreen);
  }

  async function showStartScreen(): Promise<void> {
    if (stopped) return;
    try {
      startAssets = await loadStartAssets(files.read);
    } catch (e) {
      if (stopped) return;
      setInfo(`start screen: ${e instanceof Error ? e.message : String(e)}`);
      throw e;
    }
    const [lang, edition] = await Promise.all([ensureLanguage(), ensureEdition()]);
    if (stopped) return;
    const demo = edition === "demo";
    const modes = startStore.loadModes();
    if (demo) modes.easy = true;
    const texts = startTexts(lang);
    const hidden = [
      ...(demo ? (["easy"] as const) : []),
      ...(options.touchscreen ? (["pauseOnBlur"] as const) : []),
    ];
    startScreen = new StartScreen({
      assets: startAssets.menu,
      texts: guiTexts(lang),
      startTexts: options.touchscreen ? { ...texts, fullscreenHint: "" } : texts,
      background: startAssets.background,
      state: {
        modes,
        pauseOnBlur: options.touchscreen ? true : startStore.loadPauseOnBlur(),
      },
      hidden: hidden.length ? hidden : undefined,
      detection: startDetectionLines(lang, edition),
    });
    GuiWindow.tipShift = { dx: 0, dy: 0 };
    canvas.style.cursor = "default";
    cancelAnimationFrame(startFrame);
    startFrame = requestAnimationFrame(drawStartScreen);
    setInfo("");
  }

  function hideStartScreen(): void {
    startScreen = null;
    GuiWindow.tipShift = options.touchscreen ? { dx: 0, dy: 0 } : HAND_TIP;
    canvas.style.cursor = "none";
    cancelAnimationFrame(startFrame);
  }

  function stop(): Promise<void> {
    if (stopping) return stopping;
    stopped = true;
    generation += 1;
    hideStartScreen();
    for (const off of offs.splice(0)) off();
    detachDisplay();
    detachDisplay = () => undefined;
    stopping = session.dispose().then((errors) => {
      for (const e of errors) console.warn("stopEngine:", e);
    });
    return stopping;
  }

  if (options.direct) launch(options.direct.scene.toUpperCase());
  else void showStartScreen().catch(() => undefined);

  return {
    stop,
    setTouchTool,
    confirmTouch() {
      if (!touch || stopped) return;
      // Latch only: the next frame()'s syncTouch applies the press so it is not
      // wiped by a later syncTouch(false) before game.frame runs.
      touch.confirm();
    },
    toggleMiniMap() {
      if (!touch || stopped) return;
      game?.toggleMiniMap();
    },
    exitAreas() {
      if (stopped || !game) return null;
      if (game.phase !== "playing" || !game.scene) return null;
      if (game.menuOpen || game.coat?.isOpen || game.miniMap?.isOpen || game.slotUi || game.verbWindow) {
        return null;
      }
      return {
        scrollX: game.scene.scrollX,
        areas: exitHighlightAreas(game.scene.scene.areas, game.areas),
      };
    },
    onTouchUsable(cb) {
      touchUsableCb = cb;
    },
    onTouchUi(cb) {
      touchUiCb = cb;
    },
    keyDown(key, repeat = false) {
      if (stopped || !game) return false;
      return game.keyDown(key, repeat);
    },
  };
}
