import { describe, expect, it } from "vitest";
import {
  applyDemoEntryLast,
  chooseStart,
  DEMO_ENTRY_LAST,
  DEMO_FALLBACK_SCENE,
  DEMO_SCENE,
  DIRECTORS_CUT_SCENE,
  START_SCENE,
  detectDemo,
  detectDirectorsCut,
  detectEdition,
  prepareStart,
  resolveStartScene,
  withDemoEasy,
} from "./demo";
import type { GameFiles } from "./types";

const ascii = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0));

function filesOf(map: Record<string, Uint8Array>): GameFiles {
  const lower = new Map(Object.entries(map).map(([k, v]) => [k.toLowerCase(), v]));
  return {
    async read(rel) {
      const b = lower.get(rel.toLowerCase());
      if (!b) throw new Error(`missing ${rel}`);
      return b;
    },
    async exists(rel) {
      return lower.has(rel.toLowerCase());
    },
  };
}

function withScene(...names: string[]): GameFiles {
  const map: Record<string, Uint8Array> = {};
  for (const n of names) map[`Action/${n}.phk`] = ascii("x");
  return filesOf(map);
}

describe("detectDemo", () => {
  it("is true when SC008B exists", async () => {
    expect(await detectDemo(withScene(DEMO_SCENE))).toBe(true);
  });

  it("is false when SC008B is missing", async () => {
    expect(await detectDemo(filesOf({}))).toBe(false);
  });

  it("is true when only read is available and SC008B opens", async () => {
    const files: GameFiles = {
      async read(rel) {
        if (rel.toLowerCase() === `action/${DEMO_SCENE.toLowerCase()}.phk`) return ascii("x");
        throw new Error(`missing ${rel}`);
      },
    };
    expect(await detectDemo(files)).toBe(true);
  });

  it("is false when only read is available and SC008B fails", async () => {
    const files: GameFiles = {
      async read() {
        throw new Error("missing");
      },
    };
    expect(await detectDemo(files)).toBe(false);
  });
});

describe("detectDirectorsCut", () => {
  it("is true when SC201 exists", async () => {
    expect(await detectDirectorsCut(withScene(DIRECTORS_CUT_SCENE))).toBe(true);
  });

  it("is false when SC201 is missing", async () => {
    expect(await detectDirectorsCut(filesOf({}))).toBe(false);
  });
});

describe("detectEdition", () => {
  it("picks demo when SC008B exists even with SC201", async () => {
    expect(await detectEdition(withScene(DEMO_SCENE, DIRECTORS_CUT_SCENE))).toBe("demo");
  });

  it("picks directorsCut when SC201 exists and SC008B does not", async () => {
    expect(await detectEdition(withScene(DIRECTORS_CUT_SCENE, START_SCENE))).toBe("directorsCut");
  });

  it("picks full when neither marker scene exists", async () => {
    expect(await detectEdition(withScene(START_SCENE))).toBe("full");
  });
});

describe("resolveStartScene", () => {
  it("picks SC001 when it exists (retail)", async () => {
    expect(await resolveStartScene(withScene(START_SCENE), false)).toBe(START_SCENE);
  });

  it("picks SC001 when both SC001 and SC034 exist in a demo", async () => {
    expect(await resolveStartScene(withScene(START_SCENE, DEMO_FALLBACK_SCENE), true)).toBe(START_SCENE);
  });

  it("picks SC034 in a demo when SC001 is missing", async () => {
    expect(await resolveStartScene(withScene(DEMO_FALLBACK_SCENE), true)).toBe(DEMO_FALLBACK_SCENE);
  });

  it("is null in a demo when neither start scene exists", async () => {
    expect(await resolveStartScene(withScene(DEMO_SCENE), true)).toBeNull();
  });

  it("is null in retail when SC001 is missing even if SC034 exists", async () => {
    expect(await resolveStartScene(withScene(DEMO_FALLBACK_SCENE), false)).toBeNull();
  });
});

describe("chooseStart", () => {
  it("sets home to SC034 in a demo without SC001 and enters that scene", async () => {
    const game = { startScene: START_SCENE };
    const enter = await chooseStart(game, withScene(DEMO_FALLBACK_SCENE), true);
    expect(enter).toBe(DEMO_FALLBACK_SCENE);
    expect(game.startScene).toBe(DEMO_FALLBACK_SCENE);
  });

  it("keeps an explicit override for enter while home stays resolved", async () => {
    const game = { startScene: START_SCENE };
    const enter = await chooseStart(game, withScene(START_SCENE), false, "SC050");
    expect(enter).toBe("SC050");
    expect(game.startScene).toBe(START_SCENE);
  });

  it("throws when no start scene exists", async () => {
    const game = { startScene: START_SCENE };
    await expect(chooseStart(game, filesOf({}), false)).rejects.toThrow(/SC001/);
  });
});

describe("withDemoEasy", () => {
  it("forces easy when demo is true", () => {
    expect(withDemoEasy({ easy: false }, true)).toEqual({ easy: true, demo: true });
    expect(withDemoEasy({ easy: true }, false)).toEqual({ easy: true, demo: false });
  });
});

describe("applyDemoEntryLast", () => {
  it("sets LAST to 33 for a demo start on SC034", () => {
    const values = new Map<string, number>([["LAST", 5]]);
    applyDemoEntryLast({ set: (n, v) => values.set(n, v) }, true, DEMO_FALLBACK_SCENE);
    expect(values.get("LAST")).toBe(DEMO_ENTRY_LAST);
  });

  it("leaves LAST alone when PlayOptions.vars already sets it", () => {
    const values = new Map<string, number>([["LAST", 5]]);
    applyDemoEntryLast({ set: (n, v) => values.set(n, v) }, true, DEMO_FALLBACK_SCENE, { LAST: 37 });
    expect(values.get("LAST")).toBe(5);
  });

  it("does nothing outside the demo hotel start", () => {
    const values = new Map<string, number>([["LAST", 5]]);
    applyDemoEntryLast({ set: (n, v) => values.set(n, v) }, false, DEMO_FALLBACK_SCENE);
    applyDemoEntryLast({ set: (n, v) => values.set(n, v) }, true, START_SCENE);
    expect(values.get("LAST")).toBe(5);
  });
});

describe("prepareStart", () => {
  it("enters SC034 and sets LAST for a demo without SC001", async () => {
    const values = new Map<string, number>([["LAST", 5]]);
    const game = { startScene: START_SCENE, vars: { set: (n: string, v: number) => values.set(n, v) } };
    expect(await prepareStart(game, withScene(DEMO_FALLBACK_SCENE), true)).toBe(DEMO_FALLBACK_SCENE);
    expect(values.get("LAST")).toBe(DEMO_ENTRY_LAST);
  });
});
