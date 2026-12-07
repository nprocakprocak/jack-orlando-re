// Language of the supplied game files, for the script variable LANVER.
// The original exe baked g_language into .data and set LANVER once in Game_Run.
// Here the Polish build is recognised from SC001 dialogue line 10.

import { findTalkLine, parseSceneDialogs, type Dcn } from "../formats/dialog";
import { Pak } from "../formats/pak";
import type { GameFiles } from "./types";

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
 * Keep LANVER from VARIABLE.ALL; set it to 1 when the assets are Polish.
 * No-op when the name is missing from the table (writes would be dropped).
 */
export function applyLanver(variables: Map<string, number>, polish: boolean): void {
  if (!variables.has("LANVER")) return;
  if (polish) variables.set("LANVER", 1);
}
