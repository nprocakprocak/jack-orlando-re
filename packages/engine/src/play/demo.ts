// Demo Episode build: SC008B is present, and SC006's show-car macro jumps there.
// That edition forces the easy version (LIGHTVER); the start screen locks the toggle.

import { Pak } from "../formats/pak";
import { macroHasGoto } from "../formats/scene-mcc";
import { decrypt } from "../formats/textcrypt";
import type { GameFiles, PlayOptions } from "./types";

/** Scene archive that marks the Demo Episode set. */
export const DEMO_SCENE = "SC008B";
/** Hub whose macro is rewritten in the demo to leave for DEMO_SCENE. */
export const DEMO_LINK_SCENE = "SC006";
/** Macro in DEMO_LINK_SCENE that contains GoToScene DEMO_SCENE in the demo build. */
export const DEMO_LINK_MACRO = "POKAZANIE-AUTOJAC.PBM";

/**
 * True when the assets look like the Demo Episode: Action/SC008B.phk exists, and
 * SC006's DEMO_LINK_MACRO contains GoToScene SC008B.
 */
export async function detectDemo(files: GameFiles): Promise<boolean> {
  const scenePath = `Action/${DEMO_SCENE}.phk`;
  const linkPath = `Action/${DEMO_LINK_SCENE}.phk`;
  try {
    if (files.exists) {
      if (!(await files.exists(scenePath))) return false;
      if (!(await files.exists(linkPath))) return false;
    } else {
      await files.read(scenePath);
    }
    const pak = new Pak(await files.read(linkPath));
    const entry = pak.find(`${DEMO_LINK_SCENE}.MCC`);
    if (!entry) return false;
    return macroHasGoto(decrypt(pak.read(entry)), DEMO_LINK_MACRO, DEMO_SCENE);
  } catch {
    return false;
  }
}

/** Force easy (LIGHTVER) when the assets are the Demo Episode. */
export function withDemoEasy(opts: PlayOptions, demo: boolean): PlayOptions {
  return demo ? { ...opts, easy: true, demo: true } : { ...opts, demo: false };
}
