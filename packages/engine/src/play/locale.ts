// UI and script captions selected by LanguageCode.

import { VERB_TEXTS, type VerbTexts } from "../bulletmenu/verbmenu";
import { TEXTS_DE, TEXTS_EN, TEXTS_PL, type GuiTexts } from "../gui/texts";
import { WAIT_TEXT_DE, WAIT_TEXT_EN, WAIT_TEXT_PL } from "../launcher/wait-box";
import { MAIN_MENU_TEXTS_DE, MAIN_MENU_TEXTS_EN, MAIN_MENU_TEXTS_PL, type MainMenuTexts } from "../mainmenu/texts";
import {
  AUTOSAVE_NAME_DE,
  AUTOSAVE_NAME_EN,
  AUTOSAVE_NAME_PL,
  QUICK_NAME_DE,
  QUICK_NAME_EN,
  QUICK_NAME_PL,
} from "../save/quick";
import { SLOT_TEXTS_DE, SLOT_TEXTS_EN, SLOT_TEXTS_PL, type SlotTexts } from "../save/slots";
import {
  START_TEXTS_DE,
  START_TEXTS_EN,
  START_TEXTS_PL,
  type StartDetection,
  type StartTexts,
} from "../start/screen";
import type { GameEdition } from "./demo";
import type { LanguageCode } from "./language";
import {
  JACK_REFUSALS_DE,
  JACK_REFUSALS_EN,
  JACK_REFUSALS_PL,
  type BundledRefusal,
} from "./refusals";

export function guiTexts(language: LanguageCode): GuiTexts {
  if (language === "P") return TEXTS_PL;
  if (language === "D") return TEXTS_DE;
  return TEXTS_EN;
}

export function mainMenuTexts(language: LanguageCode): MainMenuTexts {
  if (language === "P") return MAIN_MENU_TEXTS_PL;
  if (language === "D") return MAIN_MENU_TEXTS_DE;
  return MAIN_MENU_TEXTS_EN;
}

export function verbTexts(language: LanguageCode): VerbTexts {
  return VERB_TEXTS[language];
}

export function slotTexts(language: LanguageCode): SlotTexts {
  if (language === "P") return SLOT_TEXTS_PL;
  if (language === "D") return SLOT_TEXTS_DE;
  return SLOT_TEXTS_EN;
}

export function startTexts(language: LanguageCode): StartTexts {
  if (language === "P") return START_TEXTS_PL;
  if (language === "D") return START_TEXTS_DE;
  return START_TEXTS_EN;
}

/** Language and edition lines for the start screen, in the menu language. */
export function startDetectionLines(language: LanguageCode, edition: GameEdition): StartDetection {
  const st = startTexts(language);
  const editionName =
    edition === "demo" ? st.editionDemo : edition === "directorsCut" ? st.editionDirectorsCut : st.editionFull;
  return {
    language: `${st.detectedLanguage}: ${st.languageName}`,
    edition: `${st.detectedEdition}: ${editionName}`,
  };
}

export function waitText(language: LanguageCode): string {
  if (language === "P") return WAIT_TEXT_PL;
  if (language === "D") return WAIT_TEXT_DE;
  return WAIT_TEXT_EN;
}

export function refusalsFor(language: LanguageCode): BundledRefusal[] {
  if (language === "P") return JACK_REFUSALS_PL;
  if (language === "D") return JACK_REFUSALS_DE;
  return JACK_REFUSALS_EN;
}

export function quickSaveBase(language: LanguageCode): string {
  if (language === "P") return QUICK_NAME_PL;
  if (language === "D") return QUICK_NAME_DE;
  return QUICK_NAME_EN;
}

export function autosaveBase(language: LanguageCode): string {
  if (language === "P") return AUTOSAVE_NAME_PL;
  if (language === "D") return AUTOSAVE_NAME_DE;
  return AUTOSAVE_NAME_EN;
}
