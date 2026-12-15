import {
  createTranslationsBlock,
  TranslationsBlockHandle,
  uniformRows,
} from "@shared/ui/translationsBlock/buildTranslationsBlock.ts";

// The previews mount the REAL translations block with the real stylesheet and
// a fixed set of resolved cells — nothing here reimplements the block, so a
// preview cannot drift from the surface it previews (task 2.4).
//
// smia-api-realignment: one dictionary row (dictcc_api) and one machine
// translation row (google) — a fixed illustration of the kind dot (SA4),
// not a claim about what's actually configured.
const PREVIEW_LANGUAGES = ["en", "de"];

export function mountPreviewBlock(host: HTMLElement): TranslationsBlockHandle {
  const handle = createTranslationsBlock({
    languages: PREVIEW_LANGUAGES,
    rows: [
      ...uniformRows("dictionary", ["dictcc_api"], PREVIEW_LANGUAGES),
      ...uniformRows("machineTranslation", ["google"], PREVIEW_LANGUAGES),
    ],
  });

  handle.setCell("dictionary", "dictcc_api", "en", {
    status: "ok",
    candidates: [
      { text: "get going", gloss: "[verb] å komme i vei" },
      { text: "set off", gloss: "[verb] dra av gårde" },
    ],
  });
  handle.setCell("machineTranslation", "google", "en", { status: "ok", candidates: [{ text: "get moving" }] });
  handle.setCell("dictionary", "dictcc_api", "de", {
    status: "ok",
    candidates: [
      { text: "losfahren", gloss: "[verb] å kjøre av sted" },
      { text: "aufbrechen" },
    ],
  });
  handle.setCell("machineTranslation", "google", "de", { status: "ok", candidates: [{ text: "aufbrechen" }] });

  host.replaceChildren(handle.root);
  return handle;
}
