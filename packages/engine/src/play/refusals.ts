// Jack's three refusal captions, voice names, and caption widths.
// Game_Main overwrites the German .data defaults from g_language.

export interface BundledRefusal {
  text: string;
  voice: string;
  width: number;
}

export const JACK_REFUSALS_PL: BundledRefusal[] = [
  { text: "Nie mogę tego tu zostawić.", voice: "N010.SND", width: 245 },
  { text: "To jeszcze może się przydać.", voice: "N020.SND", width: 265 },
  { text: "Bardzo głupi pomysł.", voice: "N030.SND", width: 185 },
];

export const JACK_REFUSALS_EN: BundledRefusal[] = [
  { text: "That won't amount to anythin'.", voice: "N010.SND", width: 280 },
  { text: "A guy could do somethin' good with that.", voice: "N020.SND", width: 275 },
  { text: "Bad idea.", voice: "N030.SND", width: 80 },
];

/** Captions match the German build (N010 / N020 / N030). */
export const JACK_REFUSALS_DE: BundledRefusal[] = [
  { text: "So wird das wohl nichts.", voice: "N010.SND", width: 220 },
  { text: "Damit kann man sicherlich etwas gescheiteres anstellen.", voice: "N020.SND", width: 275 },
  { text: "Keine gute Idee.", voice: "N030.SND", width: 150 },
];

/** Default = Polish (Steam build). Prefer `refusalsFor(language)`. */
export const JACK_REFUSALS = JACK_REFUSALS_PL;
