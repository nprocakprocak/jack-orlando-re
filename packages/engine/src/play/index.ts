// The playable game: scenes driven by their macro scripts.
export * from "./host";
export * from "./game";
export * from "./overlay";
export { exitHighlightAreas } from "../areas/exit-highlight";
export type { ExitHighlightArea } from "../areas/exit-highlight";
export type { LanguageCode } from "./language";
export {
  detectGermanLanguage,
  detectLanguage,
  detectPolishLanguage,
  isGermanDcn,
  isPolishDcn,
} from "./language";
export {
  applyDemoEntryLast,
  chooseStart,
  DEMO_ENTRY_LAST,
  DEMO_FALLBACK_SCENE,
  DEMO_SCENE,
  START_SCENE,
  detectDemo,
  prepareStart,
  resolveStartScene,
} from "./demo";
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
