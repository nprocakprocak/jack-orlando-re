// Demo Episode build: SC008B is present. That edition forces the easy version
// (LIGHTVER); the start screen locks the toggle. The first scene is SC001 when
// present, otherwise SC034 in the demo set. Director's Cut is marked by SC201.

import type { GameFiles, PlayOptions } from "./types";

/** Scene archive that marks the Demo Episode set. */
export const DEMO_SCENE = "SC008B";
/** Scene archive that marks the Director's Cut set (cellars). */
export const DIRECTORS_CUT_SCENE = "SC201";
/** Default first scene (retail and demos that ship it). */
export const START_SCENE = "SC001";
/** Demo Episode fallback when START_SCENE is absent. */
export const DEMO_FALLBACK_SCENE = "SC034";
/**
 * LAST for a new game on DEMO_FALLBACK_SCENE: SC034 [PRE]/[INIT] place Jack
 * at the lobby walk area and start TR202 only when LAST is 33 (entry from SC033).
 * Demo saves open with that value; VARIABLE.ALL still ships LAST = 5.
 */
export const DEMO_ENTRY_LAST = 33;

/** Asset edition shown on the start screen and used for demo LIGHTVER. */
export type GameEdition = "demo" | "full" | "directorsCut";

async function sceneExists(files: GameFiles, scene: string): Promise<boolean> {
  const path = `Action/${scene}.phk`;
  try {
    if (files.exists) return await files.exists(path);
    await files.read(path);
    return true;
  } catch {
    return false;
  }
}

/**
 * True when the assets look like the Demo Episode: Action/SC008B.phk exists.
 */
export async function detectDemo(files: GameFiles): Promise<boolean> {
  return sceneExists(files, DEMO_SCENE);
}

/**
 * True when the assets look like Director's Cut: Action/SC201.phk exists.
 */
export async function detectDirectorsCut(files: GameFiles): Promise<boolean> {
  return sceneExists(files, DIRECTORS_CUT_SCENE);
}

/**
 * Demo Episode (SC008B), else Director's Cut (SC201), else the full retail set.
 */
export async function detectEdition(files: GameFiles): Promise<GameEdition> {
  if (await detectDemo(files)) return "demo";
  if (await detectDirectorsCut(files)) return "directorsCut";
  return "full";
}

/**
 * First scene for New game / the Load backdrop: SC001 when present; in a demo
 * without SC001, SC034 when that archive exists; otherwise null (caller fails).
 */
export async function resolveStartScene(files: GameFiles, demo: boolean): Promise<string | null> {
  if (await sceneExists(files, START_SCENE)) return START_SCENE;
  if (demo && (await sceneExists(files, DEMO_FALLBACK_SCENE))) return DEMO_FALLBACK_SCENE;
  return null;
}

/** Sets `game.startScene` (New game home) and returns the scene create should enter. */
export async function chooseStart(
  game: { startScene: string },
  files: GameFiles,
  demo: boolean,
  override?: string,
): Promise<string> {
  const home = await resolveStartScene(files, demo);
  const enter = override ?? home;
  if (!enter) throw new Error(`missing Action/${START_SCENE}.phk`);
  game.startScene = home ?? enter;
  return enter;
}

/** Force easy (LIGHTVER) when the assets are the Demo Episode. */
export function withDemoEasy(opts: PlayOptions, demo: boolean): PlayOptions {
  return demo ? { ...opts, easy: true, demo: true } : { ...opts, demo: false };
}

/**
 * Demo new game on SC034: set LAST so [PRE]/[INIT] run the street-entry branch
 * (position 350,370 and ActiveMacro MUSIC). Skipped when `vars` already sets LAST.
 */
export function applyDemoEntryLast(
  vars: { set(name: string, value: number): void },
  demo: boolean,
  scene: string,
  preset?: Record<string, number>,
): void {
  if (!demo || scene !== DEMO_FALLBACK_SCENE) return;
  if (preset && "LAST" in preset) return;
  vars.set("LAST", DEMO_ENTRY_LAST);
}

/** chooseStart, then applyDemoEntryLast for the scene create will enter. */
export async function prepareStart(
  game: { startScene: string; vars: { set(name: string, value: number): void } },
  files: GameFiles,
  demo: boolean,
  opts: Pick<PlayOptions, "start" | "vars"> = {},
): Promise<string> {
  const enter = await chooseStart(game, files, demo, opts.start);
  applyDemoEntryLast(game.vars, demo, enter, opts.vars);
  return enter;
}
