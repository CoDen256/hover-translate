# HoverTranslate

Translate words in video subtitles instantly! Hover over a word or phrase on
YouTube, Netflix, or Cineby to see its translation, and capture what you're
watching into [stabbur](https://github.com/kozii-d/stabbur) for later review.

This fork is **not** published to any browser store. It is a private,
Chrome-only extension built for one operator, running against a
self-hosted backend (`smia` for translation, `stabbur` for notes and
captures). The original upstream project (store listings linked below) is
a separate, unrelated codebase at this point — see `CLAUDE.md` for how far
this fork has diverged and why.

Load it unpacked via `npm run stage:chrome` → `chrome://extensions` →
"Load unpacked" → select `staging/chrome`.

# Preview

### Translate
![Translate](docs/translate.gif)

### Saving the translation to the dictionary
![Save to dictionary](docs/dictionary.gif)

# Features

- Instant Hover Translation: Hover your mouse over a word in the subtitles, and see its translation right away.
- Phrase and Sentence Translation: Select multiple words while holding Shift to translate an entire phrase.
- Multiple target languages and translation providers, rendered side-by-side as band-and-chip translations.
- Works with YouTube, Netflix, and Cineby subtitles, auto-generated or not.
- Auto-Pause Video: Videos are automatically paused when you hover over subtitles, so you can focus on the translation.
- Click to capture: clicking a hovered word opens the in-page capture surface prefilled with it, carrying the page's provenance (and the subtitle cue's timecode on video) — nothing is sent until you confirm. `Shift+click` saves the word straight to your local dictionary instead. There is no setting to configure: both gestures are always available.
- Save Words and Phrases: capture a selection into stabbur with provenance, or keep it in your local dictionary list. `Alt+Shift+C` (or the context menu) opens the same review surface for the current selection.
- Record tab audio: `Alt+Shift+R` (or the context menu) shows a recording pill in the page; it starts, stops, and survives fullscreen on its own. Trim before sending to stabbur with the slice selector in the Audio tab.
- Quick Note: `Alt+N` opens the popup straight on a hand-authored note.
- Export Dictionary: Export your saved translations from the dictionary in JSON and CSV format.
- The translation tooltip is a fixed size on its own absolute scale — it no longer tracks your subtitle settings. Customize offers four sliders in two groups, each with a live preview: the tooltip's text size and width, and the note surfaces' text size and width (the note-surface pair sizes Quick Note, the inline capture popup, the audio send form, and the translations block inside all three).

# Upstream

This is a fork of [kozii-d/hover-translate](https://github.com/kozii-d/hover-translate),
whose store listings (Chrome Web Store, Firefox Add-ons, Edge Add-ons) are
**not** this fork — they ship upstream's code, not this one's.

# Change Log
- [Change Log](https://github.com/kozii-d/hover-translate/blob/master/CHANGELOG.md)

# Acknowledgement and References
- [XTranslate](https://github.com/ixrock/XTranslate)
- [MouseTooltipTranslator](https://github.com/ttop32/MouseTooltipTranslator)
