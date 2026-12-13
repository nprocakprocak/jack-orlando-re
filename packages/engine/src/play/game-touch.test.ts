// Touch helpers and the pointer-cursor hide. No game files.
import { describe, expect, it } from "vitest";
import { AreaState } from "../areas";
import { PlayGame } from "./game";
import { touchExitLatch } from "./game-click";
import { touchAwareClickPoint, touchscreenCursor } from "./game-view";

describe("play: touchscreen cursor hide", () => {
  const draw = { image: "WSK00", x: 0, y: 0, w: 18, h: 25, scale: 1 };

  it("hides the pointer and unselected cursors; keeps tools, items, and latched exits", () => {
    expect(touchscreenCursor(false, 0, draw)).toBe(draw);
    expect(touchscreenCursor(true, 0, draw, 0, 0)).toBeNull();
    // Verb tool selected: tool cursors stay, pointer stays hidden.
    expect(touchscreenCursor(true, 1, draw, 1, 0)).toBe(draw);
    expect(touchscreenCursor(true, 4, draw, 4, 0)).toBe(draw);
    expect(touchscreenCursor(true, 0, draw, 1, 0)).toBeNull();
    // No verb: inventory hand and hover exits stay hidden.
    expect(touchscreenCursor(true, 4, draw, 0, 0)).toBeNull();
    expect(touchscreenCursor(true, 17, draw, 0, 0)).toBeNull();
    // Held item always draws.
    expect(touchscreenCursor(true, 5, draw, 0, 0)).toBe(draw);
    expect(touchscreenCursor(true, 5, null, 0, 0)).toBeNull();
    // Latched exit arrow after an exit click.
    expect(touchscreenCursor(true, 17, draw, 0, 17)).toBe(draw);
    expect(touchscreenCursor(true, 10, draw, 0, 10)).toBe(draw);
  });

  it("touchAwareClickPoint skips the tip offset when the cursor is hidden", () => {
    const tip = (x: number, y: number) => ({ x: x - 9, y: y - 12 });
    expect(touchAwareClickPoint(true, false, 100, 200, tip)).toEqual({ x: 100, y: 200 });
    expect(touchAwareClickPoint(true, true, 100, 200, tip)).toEqual({ x: 91, y: 188 });
    expect(touchAwareClickPoint(false, false, 100, 200, tip)).toEqual({ x: 91, y: 188 });
  });
});

describe("play: touch inventory helpers", () => {
  it("stowHeldItem puts the hand back and clears the verb", () => {
    const put: string[] = [];
    const inventory = {
      held: { name: "KEY.BM" } as { name: string } | null,
      marzeczy: 1,
      putBack: () => {
        put.push("back");
        inventory.held = null;
        return 0;
      },
    };
    const g = Object.create(PlayGame.prototype) as PlayGame;
    Object.assign(g, {
      inventory,
      cursor: { mode: 5 },
      verbMode: 1,
      vars: { has: () => false, get: () => 0 },
    });
    expect(g.stowHeldItem()).toBe(true);
    expect(put).toEqual(["back"]);
    expect(g.cursor.mode).toBe(0);
    expect(g.verbMode).toBe(0);
    expect(g.stowHeldItem()).toBe(false);
  });

  function touchGame(over: Record<string, unknown> = {}) {
    const g = Object.create(PlayGame.prototype) as PlayGame;
    Object.assign(
      g,
      {
        phase: "playing",
        sceneName: "SC001",
        cursor: { mode: 1, idle: false },
        verbMode: 1,
        touchExitMode: 0,
        coat: { isOpen: false },
        bar: null,
        inventory: { held: null },
        dialog: null,
        settings: { talkInterrupt: 1 },
        vars: { get: () => 0 },
        interpreter: { playerLocked: () => false, macros: [], program: { commands: [] } },
        pendingMovie: null,
        opts: { touchscreen: true },
      },
      over,
    );
    return g;
  }

  it("touchUi reports usable when the cursor is not idle and not the pointer", () => {
    const g = touchGame();
    expect(g.touchUi()).toEqual({
      usable: true,
      mode: 1,
      coatOpen: false,
      held: false,
      talking: false,
      cursorHidden: false,
      mapAvailable: false,
      gun: false,
      slotSaveOpen: false,
      editingSlot: -1,
      editText: null,
    });
    (g as unknown as { cursor: { idle: boolean } }).cursor.idle = true;
    expect(g.touchUi().usable).toBe(false);
    (g as unknown as { cursor: { mode: number; idle: boolean } }).cursor = { mode: 0, idle: false };
    expect(g.touchUi().usable).toBe(false);
    expect(g.touchUi().cursorHidden).toBe(true);
  });

  it("touchUi enables Ok for a held item with closed inventory when idle (cancel)", () => {
    const g = touchGame({
      cursor: { mode: 5, idle: true },
      verbMode: 0,
      inventory: { held: { name: "KEY.BM" } },
    });
    expect(g.touchUi()).toMatchObject({ usable: true, held: true, coatOpen: false });
    (g as unknown as { coat: { isOpen: boolean } }).coat.isOpen = true;
    expect(g.touchUi().usable).toBe(false);
    (g as unknown as { coat: { isOpen: boolean } }).coat.isOpen = false;
    (g as unknown as { cursor: { mode: number; idle: boolean } }).cursor.idle = false;
    expect(g.touchUi().usable).toBe(true);
  });

  it("touchUi reports mapAvailable and gun for the palette", () => {
    const night = touchGame({
      sceneName: "SC040",
      vars: { get: (name: string) => (name === "GUN" ? 1 : 0) },
    });
    expect(night.touchUi()).toMatchObject({ mapAvailable: true, gun: true });
    const day = touchGame({ sceneName: "SC001" });
    expect(day.touchUi()).toMatchObject({ mapAvailable: false, gun: false });
  });

  it("touchUi enables Ok while a line is spoken with talk interrupt on", () => {
    const g = touchGame({
      cursor: { mode: 0, idle: true },
      dialog: { talking: true },
      interpreter: { playerLocked: () => true, macros: [], program: { commands: [] } },
    });
    expect(g.touchUi()).toMatchObject({ usable: true, talking: true, cursorHidden: true });
    (g as unknown as { settings: { talkInterrupt: number } }).settings.talkInterrupt = 0;
    expect(g.touchUi()).toMatchObject({ usable: false, talking: false });
  });

  it("touchUi hides the cursor for an answer menu or a script lock", () => {
    const g = touchGame({
      dialog: { menu: { rows: 2 } },
      interpreter: { playerLocked: () => true, macros: [], program: { commands: [] } },
    });
    expect(g.touchUi().cursorHidden).toBe(true);
    (g as unknown as { dialog: { menu: unknown } | null }).dialog = null;
    expect(g.touchUi().cursorHidden).toBe(true);
    (
      g as unknown as {
        interpreter: { playerLocked: () => boolean; macros: unknown[]; program: { commands: unknown[] } };
      }
    ).interpreter = { playerLocked: () => false, macros: [], program: { commands: [] } };
    (g as unknown as { cursor: { mode: number; idle: boolean } }).cursor = { mode: 1, idle: false };
    expect(g.touchUi().cursorHidden).toBe(false);
  });

  it("touchUi hides inventory hand and hover exits until an exit click latches", () => {
    const hand = touchGame({ cursor: { mode: 4, idle: false }, verbMode: 0 });
    expect(hand.touchUi()).toMatchObject({ cursorHidden: true, usable: false });
    const hoverExit = touchGame({ cursor: { mode: 17, idle: false }, verbMode: 0, touchExitMode: 0 });
    expect(hoverExit.touchUi()).toMatchObject({ cursorHidden: true, usable: false });
    const latched = touchGame({ cursor: { mode: 17, idle: false }, verbMode: 0, touchExitMode: 17 });
    expect(latched.touchUi()).toMatchObject({ cursorHidden: false, usable: false });
  });

  it("touchExitLatch keeps an exit arrow after an exit macro and clears it on cancel", () => {
    const areas = [
      {
        name: "TO_OUT",
        exit: true,
        triangles: [
          [0, 0, 0, 40, 40, 0],
          [0, 40, 40, 0, 40, 40],
        ],
      },
    ];
    const g = touchGame({
      verbMode: 0,
      touchExitMode: 0,
      scene: { scene: { areas } },
      areas: new AreaState(),
    });
    const state = g as unknown as import("./game-state").GameState;
    touchExitLatch.call(state, { kind: "macro", source: "area" }, { x: 10, y: 10 });
    expect(g.touchExitMode).toBe(17);
    touchExitLatch.call(state, { kind: "ignored" }, { x: 10, y: 10 });
    expect(g.touchExitMode).toBe(17);
    touchExitLatch.call(state, { kind: "walk" }, { x: 200, y: 200 });
    expect(g.touchExitMode).toBe(0);
    g.touchExitMode = 17;
    g.verbMode = 1;
    touchExitLatch.call(state, { kind: "macro", source: "area" }, { x: 10, y: 10 });
    expect(g.touchExitMode).toBe(0);
  });

  /** Fields F1 / canOpenInventory need so an open is allowed. */
  function openAllowed(over: Record<string, unknown> = {}) {
    return {
      phase: "playing",
      dialog: null,
      sceneName: "SC001",
      scrolling: false,
      takeFlag: false,
      captionHidden: false,
      optionsRequest: false,
      coatRequest: false,
      jackPlaced: false,
      notice: { shown: false },
      pendingScene: null,
      pendingMovie: null,
      pendingFilm: null,
      interpreter: { playerLocked: () => false, macros: [], program: { commands: [] } },
      vars: { has: () => false, get: (k: string) => (k === "MENU" ? 1 : 0) },
      bullet: { open: false, close: () => undefined },
      ...over,
    };
  }

  it("toggleCoat closes an open coat via F1", () => {
    const keys: number[] = [];
    const coat = {
      isOpen: true,
      keyDown: (c: number) => {
        keys.push(c);
        coat.isOpen = false;
      },
    };
    const g = Object.create(PlayGame.prototype) as PlayGame;
    Object.assign(g, { phase: "playing", coat, bar: null });
    expect(g.toggleCoat()).toBe(true);
    expect(keys).toHaveLength(1);
    expect(coat.isOpen).toBe(false);
  });

  it("toggleCoat opens the coat and forces coatWait so a latched press cannot close it", () => {
    const coat = {
      isOpen: false,
      cursorMode: 4,
      open: () => {
        coat.isOpen = true;
      },
    };
    const g = Object.create(PlayGame.prototype) as PlayGame;
    Object.assign(
      g,
      openAllowed({
        coat,
        bar: null,
        jackUniform: false,
        inventory: { marzeczy: 1, held: null },
        audio: { pauseEffects: () => undefined },
        cursor: { mode: 0, inWindow: false },
        lastInput: { down: false, right: false, middle: false },
        coatLeftDown: false,
        coatWait: false,
      }),
    );
    expect(g.toggleCoat()).toBe(true);
    expect(coat.isOpen).toBe(true);
    expect((g as unknown as { coatWait: boolean }).coatWait).toBe(true);
  });

  it("toggleCoat opens the bar via requestOpen and waits for button release", () => {
    let openReq = false;
    const g = Object.create(PlayGame.prototype) as PlayGame;
    Object.assign(
      g,
      openAllowed({
        coat: null,
        bar: {
          isOpen: false,
          requestOpen: () => {
            openReq = true;
          },
        },
        inventory: { held: null, marzeczy: 1 },
        waitRelease: false,
        armed: true,
      }),
    );
    expect(g.toggleCoat()).toBe(true);
    expect(openReq).toBe(true);
    expect((g as unknown as { waitRelease: boolean }).waitRelease).toBe(true);
    expect((g as unknown as { armed: boolean }).armed).toBe(false);
  });

  it("toggleCoat with inventory closed and an item held stows instead of opening", () => {
    const put: string[] = [];
    const inventory = {
      held: { name: "KEY.BM" } as { name: string } | null,
      marzeczy: 1,
      putBack: () => {
        put.push("back");
        inventory.held = null;
        return 0;
      },
    };
    const g = Object.create(PlayGame.prototype) as PlayGame;
    Object.assign(
      g,
      openAllowed({
        coat: { isOpen: false },
        bar: null,
        inventory,
        cursor: { mode: 5 },
        verbMode: 1,
      }),
    );
    expect(g.toggleCoat()).toBe(true);
    expect(put).toEqual(["back"]);
    expect(inventory.held).toBeNull();
    expect(g.cursor.mode).toBe(0);
  });

  it("toggleCoat does not open coat or bar while a script lock or dialog blocks F1", () => {
    const coat = {
      isOpen: false,
      open: () => {
        coat.isOpen = true;
      },
    };
    const locked = Object.create(PlayGame.prototype) as PlayGame;
    Object.assign(
      locked,
      openAllowed({
        coat,
        bar: null,
        inventory: { held: null, marzeczy: 1 },
        audio: { pauseEffects: () => undefined },
        cursor: { mode: 0, inWindow: false },
        lastInput: { down: false, right: false, middle: false },
        coatLeftDown: false,
        coatWait: false,
        interpreter: { playerLocked: () => true, macros: [], program: { commands: [] } },
      }),
    );
    expect(locked.toggleCoat()).toBe(false);
    expect(coat.isOpen).toBe(false);

    let openReq = false;
    const dialog = Object.create(PlayGame.prototype) as PlayGame;
    Object.assign(
      dialog,
      openAllowed({
        coat: null,
        bar: {
          isOpen: false,
          requestOpen: () => {
            openReq = true;
          },
        },
        inventory: { held: null, marzeczy: 1 },
        dialog: { talking: true, menu: null },
        waitRelease: false,
        armed: true,
      }),
    );
    expect(dialog.toggleCoat()).toBe(false);
    expect(openReq).toBe(false);
  });

  it("toggleCoat closes an open bar while keeping a held item for the next press to stow", () => {
    const inventory = { held: { name: "KEY.BM" }, marzeczy: 1 };
    let closed = false;
    const g = Object.create(PlayGame.prototype) as PlayGame;
    Object.assign(g, {
      phase: "playing",
      coat: null,
      bar: {
        isOpen: true,
        closeNow: () => {
          closed = true;
          (g as unknown as { bar: { isOpen: boolean } }).bar.isOpen = false;
        },
      },
      inventory,
      cursor: { mode: 5 },
      verbMode: 0,
      armed: true,
      talkArmed: true,
      waitRelease: false,
    });
    expect(g.toggleCoat()).toBe(true);
    expect(closed).toBe(true);
    expect(inventory.held).toEqual({ name: "KEY.BM" });
    expect(g.cursor.mode).toBe(5);
  });

  it("toggleMiniMap closes with keyUp so waitClose does not stick", () => {
    const keys: string[] = [];
    const miniMap = {
      isOpen: true,
      keyDown: () => {
        keys.push("down");
      },
      keyUp: () => {
        keys.push("up");
        miniMap.isOpen = false;
      },
    };
    const g = Object.create(PlayGame.prototype) as PlayGame;
    Object.assign(g, { miniMap, phase: "playing", scene: {} });
    expect(g.toggleMiniMap()).toBe(true);
    expect(keys).toEqual(["down", "up"]);
    expect(miniMap.isOpen).toBe(false);
  });

  it("toggleMiniMap does nothing when the map is not available", () => {
    const opened: string[] = [];
    const miniMap = {
      isOpen: false,
      open: () => {
        opened.push("open");
      },
    };
    const g = Object.create(PlayGame.prototype) as PlayGame;
    Object.assign(g, { miniMap, phase: "playing", scene: {}, sceneName: "SC001" });
    expect(g.toggleMiniMap()).toBe(false);
    expect(opened).toEqual([]);
  });
});
