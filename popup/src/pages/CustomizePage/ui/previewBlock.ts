import {
  createTranslationsBlock,
  TranslationsBlockHandle,
} from "@shared/ui/translationsBlock/buildTranslationsBlock.ts";

// The previews mount the REAL translations block with the real stylesheet and
// a fixed set of resolved cells — nothing here reimplements the block, so a
// preview cannot drift from the surface it previews (task 2.4).
const PREVIEW_PROVIDERS = ["dict.cc", "google"];
const PREVIEW_LANGUAGES = ["en", "de"];

export function mountPreviewBlock(host: HTMLElement): TranslationsBlockHandle {
  const handle = createTranslationsBlock({
    sourceText: "komme i vei",
    languages: PREVIEW_LANGUAGES,
    providers: PREVIEW_PROVIDERS,
  });

  handle.setCell("dict.cc", "en", {
    status: "ok",
    candidates: [
      { text: "get going", gloss: "[verb] å komme i vei" },
      { text: "set off", gloss: "[verb] dra av gårde" },
    ],
  });
  handle.setCell("google", "en", { status: "ok", candidates: [{ text: "get moving" }] });
  handle.setCell("dict.cc", "de", {
    status: "ok",
    candidates: [
      { text: "losfahren", gloss: "[verb] å kjøre av sted" },
      { text: "aufbrechen" },
    ],
  });
  handle.setCell("google", "de", { status: "ok", candidates: [{ text: "aufbrechen" }] });

  host.replaceChildren(handle.root);
  return handle;
}
