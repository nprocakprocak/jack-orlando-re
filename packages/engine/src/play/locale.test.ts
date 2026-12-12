import { describe, expect, it } from "vitest";
import { TEXTS_DE, TEXTS_EN, TEXTS_PL } from "../gui/texts";
import { MAIN_MENU_TEXTS_DE, MAIN_MENU_TEXTS_EN, MAIN_MENU_TEXTS_PL } from "../mainmenu/texts";
import { VERB_TEXTS } from "../bulletmenu/verbmenu";
import {
  autosaveBase,
  guiTexts,
  mainMenuTexts,
  quickSaveBase,
  refusalsFor,
  slotTexts,
  startDetectionLines,
  startTexts,
  verbTexts,
  waitText,
} from "./locale";

describe("locale selectors", () => {
  it("picks the tables for P, E and D", () => {
    expect(guiTexts("P")).toBe(TEXTS_PL);
    expect(guiTexts("E")).toBe(TEXTS_EN);
    expect(guiTexts("D")).toBe(TEXTS_DE);
    expect(mainMenuTexts("P")).toBe(MAIN_MENU_TEXTS_PL);
    expect(mainMenuTexts("E")).toBe(MAIN_MENU_TEXTS_EN);
    expect(mainMenuTexts("D")).toBe(MAIN_MENU_TEXTS_DE);
    expect(verbTexts("P")).toBe(VERB_TEXTS.P);
    expect(verbTexts("D")).toBe(VERB_TEXTS.D);
  });

  it("uses the original quick-save and wait captions", () => {
    expect(quickSaveBase("P")).toBe("Szybki Zapis");
    expect(quickSaveBase("E")).toBe("Quick Save");
    expect(quickSaveBase("D")).toBe("Schnellspeichern");
    expect(autosaveBase("P")).toBe("AUTO - ZAPIS");
    expect(autosaveBase("E")).toBe("AUTOSAVE");
    expect(autosaveBase("D")).toBe("AUTOSAVE");
    expect(waitText("P")).toContain("CZEKAĆ");
    expect(waitText("E")).toContain("PLEASE WAIT");
    expect(waitText("D")).toContain("BITTE WARTEN");
  });

  it("keeps three refusals per language with matching voices", () => {
    for (const lang of ["P", "E", "D"] as const) {
      const rows = refusalsFor(lang);
      expect(rows).toHaveLength(3);
      expect(rows.map((r) => r.voice)).toEqual(["N010.SND", "N020.SND", "N030.SND"]);
    }
  });

  it("has start and slot captions for each language", () => {
    expect(startTexts("E").start).toBe("Start");
    expect(startTexts("D").easy).toContain("Leichte");
    expect(slotTexts("E").cancel).toBe("Cancel");
    expect(slotTexts("D").cancel).toBe("Abbruch");
    expect(slotTexts("D").saveTitle).toContain("Speichern");
  });

  it("writes detection lines in the menu language", () => {
    expect(startDetectionLines("P", "demo")).toEqual({
      language: "Wykryto język: polski",
      edition: "Wersja gry: demo",
    });
    expect(startDetectionLines("E", "full")).toEqual({
      language: "Detected language: English",
      edition: "Game version: full",
    });
    expect(startDetectionLines("D", "directorsCut")).toEqual({
      language: "Erkannte Sprache: Deutsch",
      edition: "Spielversion: Director's Cut",
    });
  });

  it("uses German menu captions from the German build", () => {
    expect(TEXTS_DE.mainMenu).toBe("Hauptmenü");
    expect(TEXTS_DE.musicVolume).toBe("Musiklautstärke");
    expect(TEXTS_DE.sfxVolume).toBe("SFX Lautstärke");
    expect(TEXTS_DE.talkVolume).toBe("Sprachausgabe Lautstärke");
    expect(TEXTS_DE.yes).toBe("An");
    expect(TEXTS_DE.no).toBe("Aus");
    expect(TEXTS_DE.confirmQuit).toContain("daß");
    expect(TEXTS_DE.confirmYes.trim()).toBe("Ja");
    expect(MAIN_MENU_TEXTS_DE.quit).toBe("Spiel beenden");
    expect(VERB_TEXTS.D.pointer).toBe("Gehe zu, Sprechen");
  });
});
