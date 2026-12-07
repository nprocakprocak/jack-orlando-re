// Language of the supplied game files, for LANVER and UI captions.
// The original exe baked g_language into .data. Here Polish is recognised from SC001 dialogue line 10;
// anything else is treated as English (German is not auto-detected yet).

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

/** True when dialogue line `LANGUAGE_PROBE_LINE_ID` contains the Polish probe needle. */
export function isPolishDcn(dcn: Dcn | null | undefined): boolean {
  if (!dcn) return false;
  const i = findTalkLine(dcn, LANGUAGE_PROBE_LINE_ID);
  if (i < 0) return false;
  return dcn.entries[i].text.toLowerCase().includes(POLISH_PROBE_NEEDLE.toLowerCase());
}

/** Reads Action/SC001.phk and returns whether the assets look Polish. */
export async function detectPolishLanguage(files: GameFiles): Promise<boolean> {
  const path = `Action/${LANGUAGE_PROBE_SCENE}.phk`;
  try {
    if (files.exists && !(await files.exists(path))) return false;
    const { dcn } = parseSceneDialogs(new Pak(await files.read(path)), LANGUAGE_PROBE_SCENE);
    return isPolishDcn(dcn);
  } catch {
    return false;
  }
}

/**
 * Detect UI / LANVER language from the game files.
 * Polish probe hit → `'P'`; otherwise `'E'` (no German probe yet).
 */
export async function detectLanguage(files: GameFiles): Promise<LanguageCode> {
  return (await detectPolishLanguage(files)) ? "P" : "E";
}

/**
 * Keep LANVER from VARIABLE.ALL; set it to 1 for Polish.
 * No-op when the name is missing from the table (writes would be dropped).
 */
export function applyLanver(variables: Map<string, number>, language: LanguageCode): void {
  if (!variables.has("LANVER")) return;
  if (language === "P") variables.set("LANVER", 1);
}
