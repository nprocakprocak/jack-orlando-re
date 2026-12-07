// The playable game: scenes driven by their macro scripts.
export * from "./host";
export * from "./game";
export * from "./overlay";
export type { LanguageCode } from "./language";
export { detectLanguage, detectPolishLanguage, isPolishDcn } from "./language";
export {
  autosaveBase,
  guiTexts,
  mainMenuTexts,
  quickSaveBase,
  refusalsFor,
  slotTexts,
  startTexts,
  verbTexts,
  waitText,
} from "./locale";
