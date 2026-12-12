// Language of the supplied game files, for LANVER and UI captions.
// The original exe baked g_language into .data. Here Polish and German are
// recognised from SC001 dialogue line 10; demos without SC001 use SC034 line 10.
// Anything else is English.

import { findTalkLine, parseSceneDialogs, type Dcn } from "../formats/dialog";
import { Pak } from "../formats/pak";
import { DEMO_FALLBACK_SCENE } from "./demo";
import type { GameFiles } from "./types";

/** g_language codes used by the original builds. */
export type LanguageCode = "P" | "E" | "D";

/** Scene whose opening line is used as the language probe. */
export const LANGUAGE_PROBE_SCENE = "SC001";
/** Demo fallback probe when LANGUAGE_PROBE_SCENE is absent (same as DEMO_FALLBACK_SCENE). */
export const LANGUAGE_PROBE_DEMO_SCENE = DEMO_FALLBACK_SCENE;
/** Dialogue id of the probe line (the first spoken line of the opening). */
export const LANGUAGE_PROBE_LINE_ID = 10;
/**
 * Substring of the Polish probe line. Ownership: language detection only —
 * not a caption to draw.
 */
export const POLISH_PROBE_NEEDLE = "oni pewnie nie żyją";
/**
 * Substring of the German probe line. Ownership: language detection only —
 * not a caption to draw.
 */
export const GERMAN_PROBE_NEEDLE = "Ob die tot sind";
/**
 * Polish probe on LANGUAGE_PROBE_DEMO_SCENE when SC001 is missing.
 * Ownership: language detection only — not a caption to draw.
 */
export const DEMO_POLISH_PROBE_NEEDLE = "W pokoju 101, sir";
/**
 * German probe on LANGUAGE_PROBE_DEMO_SCENE when SC001 is missing.
 * Ownership: language detection only — not a caption to draw.
 */
export const DEMO_GERMAN_PROBE_NEEDLE = "Zimmer 101, Sir";

/** True when dialogue line `LANGUAGE_PROBE_LINE_ID` contains `needle` (case-insensitive). */
export function dcnLineIncludes(dcn: Dcn | null | undefined, needle: string): boolean {
  if (!dcn) return false;
  const i = findTalkLine(dcn, LANGUAGE_PROBE_LINE_ID);
  if (i < 0) return false;
  return dcn.entries[i].text.toLowerCase().includes(needle.toLowerCase());
}

/** True when dialogue line `LANGUAGE_PROBE_LINE_ID` contains the Polish probe needle. */
export function isPolishDcn(dcn: Dcn | null | undefined): boolean {
  return dcnLineIncludes(dcn, POLISH_PROBE_NEEDLE);
}

/** True when dialogue line `LANGUAGE_PROBE_LINE_ID` contains the German probe needle. */
export function isGermanDcn(dcn: Dcn | null | undefined): boolean {
  return dcnLineIncludes(dcn, GERMAN_PROBE_NEEDLE);
}

async function sceneArchivePresent(files: GameFiles, scene: string): Promise<boolean> {
  const path = `Action/${scene}.phk`;
  try {
    if (files.exists) return await files.exists(path);
    await files.read(path);
    return true;
  } catch {
    return false;
  }
}

async function probeSceneDcn(files: GameFiles, scene: string): Promise<Dcn | null> {
  const path = `Action/${scene}.phk`;
  try {
    if (files.exists && !(await files.exists(path))) return null;
    const { dcn } = parseSceneDialogs(new Pak(await files.read(path)), scene);
    return dcn;
  } catch {
    return null;
  }
}

/** SC001 when the archive exists; otherwise SC034 for demos that omit the opening. */
async function probeLanguageDcn(files: GameFiles): Promise<{ dcn: Dcn | null; demo: boolean }> {
  if (await sceneArchivePresent(files, LANGUAGE_PROBE_SCENE)) {
    return { dcn: await probeSceneDcn(files, LANGUAGE_PROBE_SCENE), demo: false };
  }
  return { dcn: await probeSceneDcn(files, LANGUAGE_PROBE_DEMO_SCENE), demo: true };
}

function polishHit(dcn: Dcn | null, demo: boolean): boolean {
  return dcnLineIncludes(dcn, demo ? DEMO_POLISH_PROBE_NEEDLE : POLISH_PROBE_NEEDLE);
}

function germanHit(dcn: Dcn | null, demo: boolean): boolean {
  return dcnLineIncludes(dcn, demo ? DEMO_GERMAN_PROBE_NEEDLE : GERMAN_PROBE_NEEDLE);
}

/** Reads the probe scene and returns whether the assets look Polish. */
export async function detectPolishLanguage(files: GameFiles): Promise<boolean> {
  const { dcn, demo } = await probeLanguageDcn(files);
  return polishHit(dcn, demo);
}

/** Reads the probe scene and returns whether the assets look German. */
export async function detectGermanLanguage(files: GameFiles): Promise<boolean> {
  const { dcn, demo } = await probeLanguageDcn(files);
  return germanHit(dcn, demo);
}

/**
 * Detect UI / LANVER language from the game files.
 * Polish probe hit → `'P'`; German probe hit → `'D'`; otherwise `'E'`.
 * Uses SC001 line 10, or SC034 line 10 when SC001 is absent.
 */
export async function detectLanguage(files: GameFiles): Promise<LanguageCode> {
  const { dcn, demo } = await probeLanguageDcn(files);
  if (polishHit(dcn, demo)) return "P";
  if (germanHit(dcn, demo)) return "D";
  return "E";
}

/**
 * Keep LANVER from VARIABLE.ALL; set it to 1 for Polish only.
 * German and English leave the file value (normally 0).
 * No-op when the name is missing from the table (writes would be dropped).
 */
export function applyLanver(variables: Map<string, number>, language: LanguageCode): void {
  if (!variables.has("LANVER")) return;
  if (language === "P") variables.set("LANVER", 1);
}
