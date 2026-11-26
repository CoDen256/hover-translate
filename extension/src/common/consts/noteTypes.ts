import { NoteType } from "../types/stabbur.ts";

/**
 * The one note-type list every note-authoring surface renders
 * (sizing-and-surface-fixes 7.5 / D7). It used to be declared three times
 * independently — the Quick Note page, the inline capture surface and the
 * Attach Audio page — which is how they drifted to five, five and six
 * entries.
 *
 * `NOTE_TYPE_OPTIONS` is the five real stabbur note types, in the order all
 * three surfaces show them.
 */
export const NOTE_TYPE_OPTIONS: { value: NoteType; label: string }[] = [
  { value: "word", label: "Word" },
  { value: "expression", label: "Expression" },
  { value: "listening", label: "Listening" },
  { value: "pronunciation", label: "Pronunciation" },
  { value: "grammar", label: "Grammar" },
];

/**
 * The sentinel the audio send form offers ahead of the five. It is NOT a
 * stabbur note type: choosing it means the request omits the `type` key
 * entirely, so stabbur's own default-to-`word` applies. Only the audio form
 * offers it, which is why it is a separate constant rather than a sixth
 * entry in the list above.
 */
export const NOTE_TYPE_NONE = "none" as const;

export type NoteTypeChoice = NoteType | typeof NOTE_TYPE_NONE;

/** The audio send form's list: `none`, then the five real types. */
export const NOTE_TYPE_OPTIONS_WITH_NONE: { value: NoteTypeChoice; label: string }[] = [
  { value: NOTE_TYPE_NONE, label: "None" },
  ...NOTE_TYPE_OPTIONS,
];
