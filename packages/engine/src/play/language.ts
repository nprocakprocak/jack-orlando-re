// Language of the supplied game files, for LANVER and UI captions.
// The original exe baked g_language into .data. Here Polish and German are
// recognised from SC001 dialogue line 10; anything else is English.

import { findTalkLine, parseSceneDialogs, type Dcn } from "../formats/dialog";
import { Pak } from "../formats/pak";
import type { GameFiles } from "./types";

/** g_language codes used by the original builds. */
export type LanguageCode = "P" | "E" | "D";

/** Scene whose opening line is used as the language probe. */
export const LANGUAGE_PROBE_SCENE = "SC001";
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

async function probeSceneDcn(files: GameFiles): Promise<Dcn | null> {
  const path = `Action/${LANGUAGE_PROBE_SCENE}.phk`;
  try {
    if (files.exists && !(await files.exists(path))) return null;
    const { dcn } = parseSceneDialogs(new Pak(await files.read(path)), LANGUAGE_PROBE_SCENE);
    return dcn;
  } catch {
    return null;
  }
}

/** Reads Action/SC001.phk and returns whether the assets look Polish. */
export async function detectPolishLanguage(files: GameFiles): Promise<boolean> {
  return isPolishDcn(await probeSceneDcn(files));
}

/** Reads Action/SC001.phk and returns whether the assets look German. */
export async function detectGermanLanguage(files: GameFiles): Promise<boolean> {
  return isGermanDcn(await probeSceneDcn(files));
}

/**
 * Detect UI / LANVER language from the game files.
 * Polish probe hit → `'P'`; German probe hit → `'D'`; otherwise `'E'`.
 */
export async function detectLanguage(files: GameFiles): Promise<LanguageCode> {
  const dcn = await probeSceneDcn(files);
  if (isPolishDcn(dcn)) return "P";
  if (isGermanDcn(dcn)) return "D";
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
