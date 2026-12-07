import { describe, expect, it } from "vitest";
import { Pak } from "../formats/pak";
import { encrypt } from "../formats/textcrypt";
import {
  DEMO_LINK_MACRO,
  DEMO_LINK_SCENE,
  DEMO_SCENE,
  detectDemo,
  withDemoEasy,
} from "./demo";
import type { GameFiles } from "./types";

const ascii = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0));
const lines = (...l: string[]) => ascii(l.join("\r\n") + "\r\n");

function pakBytes(files: Record<string, Uint8Array>): Uint8Array {
  const names = Object.keys(files);
  let dirSize = 16;
  for (const n of names) dirSize += 12 + n.length + 1;
  const out = new Uint8Array(dirSize + names.reduce((s, n) => s + files[n].length, 0));
  const v = new DataView(out.buffer);
  out.set(ascii("PAK\0"));
  v.setUint32(4, names.length, true);
  v.setUint32(8, dirSize, true);
  let pos = 16;
  let off = dirSize;
  for (const n of names) {
    v.setUint32(pos, off, true);
    v.setUint32(pos + 4, files[n].length, true);
    v.setUint32(pos + 8, n.length + 1, true);
    out.set(ascii(n), pos + 12);
    pos += 12 + n.length + 1;
    out.set(files[n], off);
    off += files[n].length;
  }
  return out;
}

function demoLinkMcc(target: string): Uint8Array {
  return encrypt(
    lines(
      "[PRE]",
      "Let LOC1 1",
      `[${DEMO_LINK_MACRO}]`,
      "Let LAST 6",
      `GoToScene ${target}`,
      "[OTHER]",
      "GoToScene SC000D",
    ),
  );
}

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

describe("detectDemo", () => {
  it("is true when SC008B exists and the link macro goes there", async () => {
    const files = filesOf({
      [`Action/${DEMO_SCENE}.phk`]: pakBytes({ "X.BM": ascii("x") }),
      [`Action/${DEMO_LINK_SCENE}.phk`]: pakBytes({
        [`${DEMO_LINK_SCENE}.MCC`]: demoLinkMcc(DEMO_SCENE),
      }),
    });
    expect(await detectDemo(files)).toBe(true);
    expect(new Pak(await files.read(`Action/${DEMO_LINK_SCENE}.phk`)).find(`${DEMO_LINK_SCENE}.MCC`)).toBeTruthy();
  });

  it("is false when SC008B is missing", async () => {
    const files = filesOf({
      [`Action/${DEMO_LINK_SCENE}.phk`]: pakBytes({
        [`${DEMO_LINK_SCENE}.MCC`]: demoLinkMcc(DEMO_SCENE),
      }),
    });
    expect(await detectDemo(files)).toBe(false);
  });

  it("is false when the link macro goes elsewhere", async () => {
    const files = filesOf({
      [`Action/${DEMO_SCENE}.phk`]: pakBytes({ "X.BM": ascii("x") }),
      [`Action/${DEMO_LINK_SCENE}.phk`]: pakBytes({
        [`${DEMO_LINK_SCENE}.MCC`]: demoLinkMcc("SC000D"),
      }),
    });
    expect(await detectDemo(files)).toBe(false);
  });

  it("is false when the GoToScene is in another macro only", async () => {
    const mcc = encrypt(
      lines("[PRE]", `[${DEMO_LINK_MACRO}]`, "Let LAST 6", "[OTHER]", `GoToScene ${DEMO_SCENE}`),
    );
    const files = filesOf({
      [`Action/${DEMO_SCENE}.phk`]: pakBytes({ "X.BM": ascii("x") }),
      [`Action/${DEMO_LINK_SCENE}.phk`]: pakBytes({ [`${DEMO_LINK_SCENE}.MCC`]: mcc }),
    });
    expect(await detectDemo(files)).toBe(false);
  });
});

describe("withDemoEasy", () => {
  it("forces easy when demo is true", () => {
    expect(withDemoEasy({ easy: false }, true)).toEqual({ easy: true, demo: true });
    expect(withDemoEasy({ easy: true }, false)).toEqual({ easy: true, demo: false });
  });
});
