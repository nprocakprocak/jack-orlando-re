// In-game menu captions.

export interface GuiTexts {
  /** idx 0: window title; "/2" sets the letter spacing */
  title: string;
  newGame: string;
  load: string;
  save: string;
  gameCtrl: string;
  audioCtrl: string;
  about: string;
  quit: string;
  resume: string;
  gameOptionsTitle: string;
  walkSpeed: string;
  talkInterruption: string;
  showText: string;
  showBullet: string;
  yes: string;
  no: string;
  mainMenu: string;
  audioOptionsTitle: string;
  musicVolume: string;
  sfxVolume: string;
  talkVolume: string;
  reverseStereo: string;
  surround: string;
  musicDown: string;
  /** idx 31; `|` breaks the line */
  confirmQuit: string;
  confirmYes: string;
  confirmNo: string;
  ok: string;
}

/** Language 'P'. */
export const TEXTS_PL: GuiTexts = {
  title: "/2- Jack Orlando -",
  newGame: "Rozpocznij nową grę",
  load: "Załaduj grę",
  save: "Zapisz aktualną grę",
  gameCtrl: "Opcje gry",
  audioCtrl: "Opcje audio",
  about: "O grze",
  quit: "Zakończ grę",
  resume: "Wróć do gry",
  gameOptionsTitle: "Opcje gry",
  walkSpeed: "Szybkość chodu",
  talkInterruption: "Przerywanie mowy",
  showText: "Pokazać teksty",
  showBullet: "Pokazać nabój",
  yes: "Tak",
  no: "Nie",
  mainMenu: "Menu główne",
  audioOptionsTitle: "Opcje Audio",
  musicVolume: "Głośność muzyki",
  sfxVolume: "Głośność efektów",
  talkVolume: "Głośność mowy",
  reverseStereo: "Zamienić kanały stereo",
  surround: "Pseudo surround muzyki",
  musicDown: "Ściszać muzykę podczas dialogów",
  confirmQuit: "Czy na pewno chcesz zakończyć grę=?",
  confirmYes: " Tak ",
  confirmNo: " Nie ",
  ok: "Ok",
};

/** Language 'E'. */
export const TEXTS_EN: GuiTexts = {
  title: "/2- Jack Orlando -",
  newGame: "Start a new game",
  load: "Load a game",
  save: "Save the game",
  gameCtrl: "Game controls",
  audioCtrl: "Audio controls",
  about: "About game",
  quit: "Quit playing",
  resume: "Resume game",
  gameOptionsTitle: "Game controls",
  walkSpeed: "Walk speed",
  talkInterruption: "Talk interruption",
  showText: "Dialogue subtitles",
  showBullet: "Show bullet",
  yes: "Yes",
  no: "No",
  mainMenu: "Main menu",
  audioOptionsTitle: "Audio controls",
  musicVolume: "Music volume",
  sfxVolume: "SFX volume",
  talkVolume: "Talking volume",
  reverseStereo: "Reverse stereo",
  surround: "Pseudo surround music",
  musicDown: "Decrease music volume during dialogue",
  confirmQuit: "Are you sure you want to quit playing=?",
  confirmYes: " Yes ",
  confirmNo: " No ",
  ok: "Ok",
};

/** Language 'D' (captions from the German build menus). */
export const TEXTS_DE: GuiTexts = {
  title: "/2- Jack Orlando -",
  newGame: "Neues Spiel beginnen",
  load: "Spiel laden",
  save: "Aktuelles Spiel speichern",
  gameCtrl: "Spielsteuerung",
  audioCtrl: "Audio-Steuerung",
  about: "Spiel-Info",
  quit: "Spiel beenden",
  resume: "Spiel fortsetzen",
  gameOptionsTitle: "Spielsteuerung",
  walkSpeed: "Laufgeschwindigkeit",
  talkInterruption: "Sprachunterbrechung",
  showText: "Dialogtext",
  showBullet: "Patrone zeigen",
  /** Toggle captions in Spielsteuerung / Audio-Steuerung. */
  yes: "An",
  no: "Aus",
  mainMenu: "Hauptmenü",
  audioOptionsTitle: "Audio-Steuerung",
  musicVolume: "Musiklautstärke",
  sfxVolume: "SFX Lautstärke",
  talkVolume: "Sprachausgabe Lautstärke",
  reverseStereo: "Stereo umkehren",
  surround: "Pseudo-Surround Musik",
  musicDown: "Leisere Musik beim Dialog",
  /** `daß` is the spelling in the German build; `=` is a 3 px gap before `?`. */
  confirmQuit: "Sind Sie sicher, daß Sie nicht mehr spielen möchten=?",
  confirmYes: " Ja ",
  confirmNo: " Nein ",
  ok: "Ok",
};
