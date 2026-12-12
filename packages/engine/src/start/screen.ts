// The start screen: a window drawn with the in-game menu components (frame, buttons,
// the Resource.pak fonts) over a scene picture. Not a screen of the original (it starts straight into the intro;
// the easy version is chosen in the launcher JackStart.exe). No DOM: the host feeds the input.
import type { Surface16 } from "../render/surface";
import { blitCopy, createSurface } from "../render/surface";
import { darkenRect } from "../gui/darken";
import { COLOR_BLUE, COLOR_OUTLINE_BLACK, COLOR_WHITE, COLOR_YELLOW, centerOffset } from "../gui/draw";
import type { GuiTexts } from "../gui/texts";
import { GuiWindow, SCREEN_H, SCREEN_W, type WindowAssets } from "../gui/window";
import { MODE_PENDING, cycleMode, type GameModes, type ModeKey } from "./modes";

/** What the screen shows and edits.: the bullet row is gone (BulletOnOff stays in "Opcje gry" only). */
export interface StartState {
  modes: GameModes;
  pauseOnBlur: boolean;
}

export type RowKey = ModeKey | "pauseOnBlur";

export type StartAction =
  | { type: "start" }
  /** a value changed; `state` is the new state to persist */
  | { type: "change"; key: RowKey; state: StartState };

export interface StartTexts {
  /** window title; "/2" sets the letter spacing */
  title: string;
  /** prefix before the detected language name */
  detectedLanguage: string;
  /** this UI language's own name (menu language = detected language) */
  languageName: string;
  /** prefix before the detected edition name */
  detectedEdition: string;
  editionDemo: string;
  editionFull: string;
  editionDirectorsCut: string;
  /** the big button; not `newGame` of the F4 menu (user request) */
  start: string;
  inventory: string;
  coat: string;
  bar: string;
  easy: string;
  saves: string;
  saveFiles: string;
  saveSlots: string;
  pauseOnBlur: string;
  pendingNote: string;
  /** small line under the Start button */
  fullscreenHint: string;
}

export const START_TEXTS_PL: StartTexts = {
  title: "/2- Wybierz tryb gry -",
  detectedLanguage: "Wykryto język",
  languageName: "polski",
  detectedEdition: "Wersja gry",
  editionDemo: "demo",
  editionFull: "pełna",
  editionDirectorsCut: "Director's Cut",
  start: "Start",
  inventory: "Ekwipunek",
  coat: "Płaszcz",
  bar: "Górna belka",
  easy: "Wersja łatwa",
  saves: "Zapis gry",
  saveFiles: "Pliki na dysku",
  saveSlots: "Sloty w grze",
  pauseOnBlur: "Pauza poza oknem gry",
  pendingNote: "Przyciemnione: jeszcze nie działa w grze",
  fullscreenHint: "Naciśnij F, aby przełączać tryb pełnoekranowy",
};

/** Engine start-screen captions (not from the original exe). */
export const START_TEXTS_EN: StartTexts = {
  title: "/2- Choose game mode -",
  detectedLanguage: "Detected language",
  languageName: "English",
  detectedEdition: "Game version",
  editionDemo: "demo",
  editionFull: "full",
  editionDirectorsCut: "Director's Cut",
  start: "Start",
  inventory: "Inventory",
  coat: "Coat",
  bar: "Top bar",
  easy: "Easy version",
  saves: "Save game",
  saveFiles: "Files on disk",
  saveSlots: "In-game slots",
  pauseOnBlur: "Pause when the game window blurs",
  pendingNote: "Dimmed: not working in the game yet",
  fullscreenHint: "Press F to toggle fullscreen",
};

/** Engine start-screen captions (not from the original exe). */
export const START_TEXTS_DE: StartTexts = {
  title: "/2- Spielmodus wählen -",
  detectedLanguage: "Erkannte Sprache",
  languageName: "Deutsch",
  detectedEdition: "Spielversion",
  editionDemo: "Demo",
  editionFull: "Vollversion",
  editionDirectorsCut: "Director's Cut",
  start: "Start",
  inventory: "Inventar",
  coat: "Mantel",
  bar: "Obere Leiste",
  easy: "Leichte Version",
  saves: "Spielstand",
  saveFiles: "Auf Festplatte",
  saveSlots: "Im Spiel",
  pauseOnBlur: "Pause außerhalb des Spielfensters",
  pendingNote: "Abgedunkelt: funktioniert im Spiel noch nicht",
  fullscreenHint: "F drücken, um den Vollbildmodus umzuschalten",
};

export const WINDOW_W = 560;
/** room for two detection lines above the title */
export const WINDOW_H = 402;
export const DETECT_LANG_Y = 10;
export const DETECT_EDITION_Y = 26;
/** gap below the edition line so the yellow title is not cramped */
export const TITLE_Y = 60;
export const ROW_Y0 = 108;
export const ROW_DY = 44;
export const VALUE_X = 360;
export const VALUE_W = 180;
export const VALUE_H = 32;
export const LABEL_X = 15;
export const START_W = 370;
export const START_H = 33;
/** Start button Y with all four rows visible */
export const START_Y = 302;
/** gap between the last row and the Start button */
export const ROW_TO_START = START_Y - ROW_Y0 - 4 * ROW_DY;
/** small-font line under the Start button (four-row layout) */
export const HINT_Y = START_Y + START_H + 8;
/** chrome below the Start button Y (hint + pending note room) */
export const START_BOTTOM = WINDOW_H - START_Y;
/** darkening of a pending row (0..32, the window interior uses 16) */
export const PENDING_DARKEN = 20;
/** darkening of the whole background under the window (0..32) **[engine, user requests 2026-11-09, 2026-11-15, 2026-11-16]**:
 * SETUP_OK.BM blended too much with the translucent window; the window snapshots the darkened background, so its interior is
 * darkened by this plus its own 16 */
export const BACKGROUND_DARKEN = 14;

interface Row {
  key: RowKey;
  label: string;
  value: string;
  pending: string | null;
}

/** Localized detection lines drawn above the title. */
export interface StartDetection {
  language: string;
  edition: string;
}

export interface StartScreenOptions {
  assets: WindowAssets;
  texts: GuiTexts;
  startTexts?: StartTexts;
  /** 640 x 480 picture under the window */
  background: Surface16;
  state: StartState;
  /** default: MODE_PENDING */
  pending?: { readonly [K in ModeKey]: string | null };
  /**
   * Rows omitted from the window. Hidden `easy` / `pauseOnBlur` stay forced on
   * (Demo Episode / touchscreen).
   */
  hidden?: readonly RowKey[];
  /** language / edition summary above the title */
  detection?: StartDetection;
}

export class StartScreen {
  state: StartState;
  /** the background with BACKGROUND_DARKEN applied; the window snapshots it, so its interior is darkened too */
  private readonly dimmed: Surface16;
  private window!: GuiWindow;
  private readonly st: StartTexts;
  private readonly pending: { readonly [K in ModeKey]: string | null };
  private readonly hidden: ReadonlySet<RowKey>;
  private startY = START_Y;
  private hintY = HINT_Y;

  constructor(private readonly o: StartScreenOptions) {
    this.state = { ...o.state, modes: { ...o.state.modes } };
    this.st = o.startTexts ?? START_TEXTS_PL;
    this.pending = o.pending ?? MODE_PENDING;
    this.hidden = new Set(o.hidden ?? []);
    if (this.hidden.has("easy")) this.state.modes.easy = true;
    if (this.hidden.has("pauseOnBlur")) this.state.pauseOnBlur = true;
    this.dimmed = this.dimBackground();
    this.build();
  }

  /** Visible rows top to bottom. */
  rows(): Row[] {
    const { texts } = this.o;
    const st = this.st;
    const s = this.state;
    const yesNo = (v: boolean) => (v ? texts.yes : texts.no);
    const all: Row[] = [
      {
        key: "inventory",
        label: st.inventory,
        value: s.modes.inventory === "coat" ? st.coat : st.bar,
        pending: this.pending.inventory,
      },
      {
        key: "easy",
        label: st.easy,
        value: yesNo(s.modes.easy),
        pending: this.pending.easy,
      },
      {
        key: "saves",
        label: st.saves,
        value: s.modes.saves === "files" ? st.saveFiles : st.saveSlots,
        pending: this.pending.saves,
      },
      { key: "pauseOnBlur", label: st.pauseOnBlur, value: yesNo(s.pauseOnBlur), pending: null },
    ];
    return all.filter((r) => !this.hidden.has(r.key));
  }

  get win(): GuiWindow {
    return this.window;
  }

  private dimBackground(): Surface16 {
    const s = createSurface(SCREEN_W, SCREEN_H);
    blitCopy(this.o.background, 0, 0, SCREEN_W, SCREEN_H, s, 0, 0);
    darkenRect(s, 0, 0, SCREEN_W, SCREEN_H, BACKGROUND_DARKEN);
    return s;
  }

  private build(): void {
    const rows = this.rows();
    this.startY = ROW_Y0 + rows.length * ROW_DY + ROW_TO_START;
    this.hintY = this.startY + START_H + 8;
    const windowH = this.startY + START_BOTTOM;
    const { assets } = this.o;
    const w = new GuiWindow(assets, this.dimmed, 0, 0, WINDOW_W, windowH, true);
    const det = this.o.detection;
    if (det) {
      w.addLabel(det.language, true, 0, DETECT_LANG_Y, COLOR_BLUE, COLOR_WHITE, false);
      w.addLabel(det.edition, true, 0, DETECT_EDITION_Y, COLOR_BLUE, COLOR_WHITE, false);
    }
    w.addLabel(this.st.title, true, 0, TITLE_Y, COLOR_OUTLINE_BLACK, COLOR_YELLOW);
    // button 1, so Enter starts (Gui_RunWindow: Enter presses button 1)
    w.addButton("Start", this.st.start, centerOffset(WINDOW_W, START_W) - 1, this.startY, START_W, START_H);
    rows.forEach((r, i) => {
      const y = ROW_Y0 + i * ROW_DY;
      w.addLabel(r.label, false, LABEL_X, y + 6, COLOR_BLUE, COLOR_WHITE);
      w.addButton(r.key, r.value, VALUE_X, y, VALUE_W, VALUE_H, true, true);
    });
    w.addLabel(this.st.fullscreenHint, true, 0, this.hintY, COLOR_BLUE, COLOR_WHITE, false);
    if (rows.some((r) => r.pending))
      w.addLabel(this.st.pendingNote, true, 0, this.hintY + 18, COLOR_BLUE, COLOR_WHITE, false);
    this.window = w;
  }

  /** Applies a click on a row; a pending or hidden row does nothing. */
  press(key: RowKey): StartAction[] {
    const row = this.rows().find((r) => r.key === key);
    if (!row || row.pending) return [];
    const s = this.state;
    if (key === "pauseOnBlur") s.pauseOnBlur = !s.pauseOnBlur;
    else s.modes = cycleMode(s.modes, key, this.pending);
    this.build();
    return [{ type: "change", key, state: { ...s, modes: { ...s.modes } } }];
  }

  private handle(events: ReturnType<GuiWindow["pointerUp"]>): StartAction[] {
    const out: StartAction[] = [];
    for (const e of events) {
      if (e.kind !== "press") continue;
      if (e.name === "Start") out.push({ type: "start" });
      else out.push(...this.press(e.name as RowKey));
    }
    return out;
  }

  pointerDown(x: number, y: number): StartAction[] {
    return this.handle(this.window.pointerDown(x, y));
  }

  pointerMove(x: number, y: number): StartAction[] {
    return this.handle(this.window.pointerMove(x, y));
  }

  pointerUp(x: number, y: number): StartAction[] {
    return this.handle(this.window.pointerUp(x, y));
  }

  keyDown(key: string): StartAction[] {
    return this.handle(this.window.keyDown(key));
  }

  keyUp(key: string): StartAction[] {
    return this.handle(this.window.keyUp(key));
  }

  /** Background, window, pending rows darkened. */
  draw(screen: Surface16): void {
    blitCopy(this.dimmed, 0, 0, SCREEN_W, SCREEN_H, screen, 0, 0);
    this.window.draw(screen);
    const w = this.window;
    this.rows().forEach((r, i) => {
      if (r.pending)
        darkenRect(
          screen,
          w.x + LABEL_X - 4,
          w.y + ROW_Y0 + i * ROW_DY - 2,
          WINDOW_W - 2 * (LABEL_X - 4),
          VALUE_H + 4,
          PENDING_DARKEN,
        );
    });
  }

  /** A fresh 640 x 480 frame. */
  render(): Surface16 {
    const s = createSurface(SCREEN_W, SCREEN_H);
    this.draw(s);
    return s;
  }
}
