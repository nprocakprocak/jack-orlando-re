// Touch helpers and the pointer-cursor hide. No game files.
import { describe, expect, it } from "vitest";
import { PlayGame } from "./game";
import { touchscreenCursor } from "./game-view";

describe("play: touchscreen cursor hide", () => {
  const draw = { image: "WSK00", x: 0, y: 0, w: 18, h: 25, scale: 1 };

  it("hides mode 0 only when touchscreen is on", () => {
    expect(touchscreenCursor(false, 0, draw)).toBe(draw);
    expect(touchscreenCursor(true, 0, draw)).toBeNull();
    expect(touchscreenCursor(true, 1, draw)).toBe(draw);
    expect(touchscreenCursor(true, 5, null)).toBeNull();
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
        cursor: { mode: 1, idle: false },
        coat: { isOpen: false },
        bar: null,
        inventory: { held: null },
        dialog: null,
        settings: { talkInterrupt: 1 },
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
    });
    (g as unknown as { cursor: { idle: boolean } }).cursor.idle = true;
    expect(g.touchUi().usable).toBe(false);
    (g as unknown as { cursor: { mode: number; idle: boolean } }).cursor = { mode: 0, idle: false };
    expect(g.touchUi().usable).toBe(false);
    expect(g.touchUi().cursorHidden).toBe(true);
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
    (g as unknown as { interpreter: { playerLocked: () => boolean; macros: unknown[]; program: { commands: unknown[] } } }).interpreter =
      { playerLocked: () => false, macros: [], program: { commands: [] } };
    (g as unknown as { cursor: { mode: number; idle: boolean } }).cursor = { mode: 1, idle: false };
    expect(g.touchUi().cursorHidden).toBe(false);
  });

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
    Object.assign(g, {
      phase: "playing",
      coat,
      bar: null,
      dialog: null,
      jackUniform: false,
      inventory: { marzeczy: 1 },
      vars: { has: () => false, get: () => 0 },
      bullet: { close: () => undefined },
      audio: { pauseEffects: () => undefined },
      cursor: { mode: 0, inWindow: false },
      lastInput: { down: false, right: false, middle: false },
      coatRequest: false,
      coatLeftDown: false,
      coatWait: false,
    });
    expect(g.toggleCoat()).toBe(true);
    expect(coat.isOpen).toBe(true);
    expect((g as unknown as { coatWait: boolean }).coatWait).toBe(true);
  });

  it("toggleCoat opens the bar via requestOpen and waits for button release", () => {
    let openReq = false;
    const g = Object.create(PlayGame.prototype) as PlayGame;
    Object.assign(g, {
      phase: "playing",
      coat: null,
      bar: {
        isOpen: false,
        requestOpen: () => {
          openReq = true;
        },
      },
      bullet: { close: () => undefined },
      inventory: { held: null, marzeczy: 1 },
      vars: { has: () => false, get: () => 0 },
      waitRelease: false,
      armed: true,
    });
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
    Object.assign(g, {
      phase: "playing",
      coat: { isOpen: false },
      bar: null,
      inventory,
      cursor: { mode: 5 },
      verbMode: 1,
      vars: { has: () => false, get: () => 0 },
    });
    expect(g.toggleCoat()).toBe(true);
    expect(put).toEqual(["back"]);
    expect(inventory.held).toBeNull();
    expect(g.cursor.mode).toBe(0);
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
});
