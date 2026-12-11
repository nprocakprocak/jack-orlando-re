// Exit-named .ACE areas that are currently interactive (for a highlight overlay).
import type { Area } from "../formats/scene";
import { isEnabledExit } from "./hit";
import type { AreaState } from "./state";

/** One exit area's triangles in scene coordinates. */
export interface ExitHighlightArea {
  name: string;
  triangles: number[][];
}

/**
 * Enabled exit areas (LEWO, PRAWO, TO_IN, …) that SETSPECAREA has not hidden.
 * Triangles stay in scene space; the host subtracts scroll when drawing.
 */
export function exitHighlightAreas(areas: readonly Area[], st: AreaState): ExitHighlightArea[] {
  const out: ExitHighlightArea[] = [];
  for (let i = 0; i < areas.length; i++) {
    if (!isEnabledExit(areas, st, i)) continue;
    if (st.special[i] === 0) continue;
    out.push({ name: areas[i].name, triangles: areas[i].triangles });
  }
  return out;
}
