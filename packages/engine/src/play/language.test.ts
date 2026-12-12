import { describe, expect, it } from "vitest";
import { encodeMazovia } from "../dialog/caption";
import { parseDcn, parseSceneDialogs, type Dcn } from "../formats/dialog";
import { Pak } from "../formats/pak";
import { encrypt } from "../formats/textcrypt";
import {
  applyLanver,
  DEMO_GERMAN_PROBE_NEEDLE,
  DEMO_POLISH_PROBE_NEEDLE,
  detectGermanLanguage,
  detectLanguage,
  detectPolishLanguage,
  GERMAN_PROBE_NEEDLE,
  isGermanDcn,
  isPolishDcn,
  LANGUAGE_PROBE_DEMO_SCENE,
  LANGUAGE_PROBE_LINE_ID,
  LANGUAGE_PROBE_SCENE,
  POLISH_PROBE_NEEDLE,
} from "./language";
import type { GameFiles } from "./types";

function dcnOf(entries: Dcn["entries"]): Dcn {
  return { entries, dialogs: [] };
}

function line(id: number, text: string): Dcn["entries"][number] {
  return { id, text, width: 100, sound: "T.SND" };
}

const ascii = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0));

/** Plain .DCN bytes: id + Mazovia text token + width + sound. */
function plainDcn(id: number, unicodeText: string): Uint8Array {
  const mazovia = encodeMazovia(unicodeText.replaceAll(" ", "_"));
  const head = ascii(`${id} `);
  const tail = ascii(` 120 T010.SND\r\n`);
  const out = new Uint8Array(head.length + mazovia.length + tail.length);
  out.set(head, 0);
  out.set(mazovia, head.length);
  out.set(tail, head.length + mazovia.length);
  return out;
}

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

function filesOf(bytes: Uint8Array): GameFiles {
  return {
    async read() {
      return bytes;
    },
  };
}

/** Map `Action/SCxxx.phk` → pak bytes; `exists` matches the keys. */
function sceneFiles(map: Record<string, Uint8Array>): GameFiles {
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

function scenePak(scene: string, needle: string): Uint8Array {
  return pakBytes({ [`${scene}.DCN`]: encrypt(plainDcn(10, `Label ${needle} end`)) });
}

describe("isPolishDcn", () => {
  it("is true when line 10 contains the Polish probe needle", () => {
    const d = dcnOf([line(LANGUAGE_PROBE_LINE_ID, `Open: ${POLISH_PROBE_NEEDLE}.`)]);
    expect(isPolishDcn(d)).toBe(true);
  });

  it("is case-insensitive on the needle", () => {
    const d = dcnOf([line(10, "ONI PEWNIE NIE ŻYJĄ — short label")]);
    expect(isPolishDcn(d)).toBe(true);
  });

  it("is false for another language on line 10", () => {
    expect(isPolishDcn(dcnOf([line(10, "Short invented English label")]))).toBe(false);
    expect(isPolishDcn(dcnOf([line(10, GERMAN_PROBE_NEEDLE)]))).toBe(false);
  });

  it("is false when line 10 is missing or the table is empty", () => {
    expect(isPolishDcn(null)).toBe(false);
    expect(isPolishDcn(dcnOf([]))).toBe(false);
    expect(isPolishDcn(dcnOf([line(11, POLISH_PROBE_NEEDLE)]))).toBe(false);
  });
});

describe("isGermanDcn", () => {
  it("is true when line 10 contains the German probe needle", () => {
    const d = dcnOf([line(LANGUAGE_PROBE_LINE_ID, `Open: ${GERMAN_PROBE_NEEDLE}.`)]);
    expect(isGermanDcn(d)).toBe(true);
  });

  it("is case-insensitive on the needle", () => {
    expect(isGermanDcn(dcnOf([line(10, "OB DIE TOT SIND — short label")]))).toBe(true);
  });

  it("is false for Polish or English on line 10", () => {
    expect(isGermanDcn(dcnOf([line(10, POLISH_PROBE_NEEDLE)]))).toBe(false);
    expect(isGermanDcn(dcnOf([line(10, "Short invented English label")]))).toBe(false);
  });
});

describe("applyLanver", () => {
  it("keeps VARIABLE.ALL when the language is not Polish", () => {
    const vars = new Map([
      ["LANVER", 0],
      ["GUN", 0],
    ]);
    applyLanver(vars, "E");
    expect(vars.get("LANVER")).toBe(0);
  });

  it("keeps LANVER at 0 for German", () => {
    const vars = new Map([["LANVER", 0]]);
    applyLanver(vars, "D");
    expect(vars.get("LANVER")).toBe(0);
  });

  it("sets LANVER to 1 for Polish", () => {
    const vars = new Map([["LANVER", 0]]);
    applyLanver(vars, "P");
    expect(vars.get("LANVER")).toBe(1);
  });

  it("does not invent LANVER when the name is absent", () => {
    const vars = new Map([["GUN", 0]]);
    applyLanver(vars, "P");
    expect(vars.has("LANVER")).toBe(false);
  });
});

describe("detectLanguage", () => {
  it("returns P, D, or E from the probe line", async () => {
    const polish = encrypt(plainDcn(10, `Label ${POLISH_PROBE_NEEDLE} end`));
    const german = encrypt(plainDcn(10, `Label ${GERMAN_PROBE_NEEDLE} end`));
    const other = encrypt(plainDcn(10, "Short invented foreign label"));
    expect(await detectLanguage(filesOf(pakBytes({ "SC001.DCN": polish })))).toBe("P");
    expect(await detectLanguage(filesOf(pakBytes({ "SC001.DCN": german })))).toBe("D");
    expect(await detectLanguage(filesOf(pakBytes({ "SC001.DCN": other })))).toBe("E");
  });

  it("uses SC034 demo needles when SC001 is missing", async () => {
    const polish = sceneFiles({
      [`Action/${LANGUAGE_PROBE_DEMO_SCENE}.phk`]: scenePak(LANGUAGE_PROBE_DEMO_SCENE, DEMO_POLISH_PROBE_NEEDLE),
    });
    const german = sceneFiles({
      [`Action/${LANGUAGE_PROBE_DEMO_SCENE}.phk`]: scenePak(LANGUAGE_PROBE_DEMO_SCENE, DEMO_GERMAN_PROBE_NEEDLE),
    });
    const other = sceneFiles({
      [`Action/${LANGUAGE_PROBE_DEMO_SCENE}.phk`]: scenePak(LANGUAGE_PROBE_DEMO_SCENE, "Short invented hotel label"),
    });
    expect(await detectLanguage(polish)).toBe("P");
    expect(await detectLanguage(german)).toBe("D");
    expect(await detectLanguage(other)).toBe("E");
  });

  it("prefers SC001 over SC034 when both exist", async () => {
    const files = sceneFiles({
      [`Action/${LANGUAGE_PROBE_SCENE}.phk`]: scenePak(LANGUAGE_PROBE_SCENE, POLISH_PROBE_NEEDLE),
      [`Action/${LANGUAGE_PROBE_DEMO_SCENE}.phk`]: scenePak(LANGUAGE_PROBE_DEMO_SCENE, DEMO_GERMAN_PROBE_NEEDLE),
    });
    expect(await detectLanguage(files)).toBe("P");
  });
});

describe("detectPolishLanguage", () => {
  it("reads Action/SC001.phk and matches the probe line", async () => {
    const body = encrypt(plainDcn(10, `Label ${POLISH_PROBE_NEEDLE} end`));
    const bytes = pakBytes({ "SC001.DCN": body });
    const files: GameFiles = {
      async read(rel) {
        if (rel.toLowerCase() === "action/sc001.phk") return bytes;
        throw new Error(`missing ${rel}`);
      },
      async exists(rel) {
        return rel.toLowerCase() === "action/sc001.phk";
      },
    };
    expect(await detectPolishLanguage(files)).toBe(true);
    expect(isPolishDcn(parseSceneDialogs(new Pak(bytes), "SC001").dcn)).toBe(true);
  });

  it("returns false when the archive is missing", async () => {
    const files: GameFiles = {
      async read() {
        throw new Error("no file");
      },
      async exists() {
        return false;
      },
    };
    expect(await detectPolishLanguage(files)).toBe(false);
  });

  it("returns false when line 10 has a different wording", async () => {
    const body = encrypt(plainDcn(10, "Short invented foreign label"));
    const bytes = pakBytes({ "SC001.DCN": body });
    const files: GameFiles = {
      async read() {
        return bytes;
      },
    };
    expect(await detectPolishLanguage(files)).toBe(false);
  });
});

describe("detectGermanLanguage", () => {
  it("reads Action/SC001.phk and matches the German probe", async () => {
    const body = encrypt(plainDcn(10, `Label ${GERMAN_PROBE_NEEDLE} end`));
    const bytes = pakBytes({ "SC001.DCN": body });
    const files: GameFiles = {
      async read(rel) {
        if (rel.toLowerCase() === "action/sc001.phk") return bytes;
        throw new Error(`missing ${rel}`);
      },
      async exists(rel) {
        return rel.toLowerCase() === "action/sc001.phk";
      },
    };
    expect(await detectGermanLanguage(files)).toBe(true);
    expect(await detectPolishLanguage(files)).toBe(false);
  });

  it("matches the demo German probe on SC034 when SC001 is missing", async () => {
    const files = sceneFiles({
      [`Action/${LANGUAGE_PROBE_DEMO_SCENE}.phk`]: scenePak(LANGUAGE_PROBE_DEMO_SCENE, DEMO_GERMAN_PROBE_NEEDLE),
    });
    expect(await detectGermanLanguage(files)).toBe(true);
    expect(await detectPolishLanguage(files)).toBe(false);
  });
});

describe("detectPolishLanguage demo fallback", () => {
  it("matches the demo Polish probe on SC034 when SC001 is missing", async () => {
    const files = sceneFiles({
      [`Action/${LANGUAGE_PROBE_DEMO_SCENE}.phk`]: scenePak(LANGUAGE_PROBE_DEMO_SCENE, DEMO_POLISH_PROBE_NEEDLE),
    });
    expect(await detectPolishLanguage(files)).toBe(true);
    expect(await detectGermanLanguage(files)).toBe(false);
  });
});

describe("parseDcn round-trip of the probe needle", () => {
  it("decodes Mazovia so isPolishDcn sees the Unicode needle", () => {
    const d = parseDcn(plainDcn(10, `x ${POLISH_PROBE_NEEDLE} y`));
    expect(isPolishDcn(d)).toBe(true);
  });

  it("decodes Mazovia so isGermanDcn sees the Unicode needle", () => {
    const d = parseDcn(plainDcn(10, `x ${GERMAN_PROBE_NEEDLE} y`));
    expect(isGermanDcn(d)).toBe(true);
  });
});
