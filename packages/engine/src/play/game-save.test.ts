// Slot load cancel. No game files.
import { describe, expect, it } from "vitest";
import { createSurface } from "../render/surface";
import { slotEvents } from "./game-save";
import { shell } from "./testing";

describe("play: launcher load cancel", () => {
  function slotShell(fromLauncher: boolean) {
    const exits: string[] = [];
    const paused: boolean[] = [];
    const g = shell({
      phase: "playing",
      exit: null,
      opts: {
        save: {},
        onExit: (reason: string) => exits.push(reason),
      },
      audio: { pauseEffects: (on: boolean) => paused.push(on) },
      cursor: { mode: 0 },
      verbMode: 0,
      inventory: { held: null },
      armed: true,
      talkArmed: true,
      lastInput: { escape: false },
      menuInput: null,
      slotUi: {
        win: {},
        kind: "load",
        scene: createSurface(1, 1),
        screen: createSurface(1, 1),
        down: false,
        fromMenu: false,
        fromLauncher,
      },
    });
    return { g, exits, paused };
  }

  it("Cancel of the launcher load window returns to the main menu", () => {
    const { g, exits, paused } = slotShell(true);
    slotEvents.call(g, [{ kind: "cancel" }]);
    expect(g.slotUi).toBeNull();
    expect(g.exit).toBe("quit");
    expect(g.phase).toBe("finished");
    expect(exits).toEqual(["quit"]);
    expect(paused).toEqual([false]);
  });

  it("Cancel of an ordinary load window stays in the game", () => {
    const { g, exits, paused } = slotShell(false);
    slotEvents.call(g, [{ kind: "cancel" }]);
    expect(g.slotUi).toBeNull();
    expect(g.exit).toBeNull();
    expect(g.phase).toBe("playing");
    expect(exits).toEqual([]);
    expect(paused).toEqual([false]);
  });
});
