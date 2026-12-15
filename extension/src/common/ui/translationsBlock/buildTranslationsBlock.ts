// The band-and-chip translations block, shared verbatim between the
// content-script tooltip and the popup's note surfaces (design D2/D3 of
// capture-and-tooltip-ux). Framework-agnostic DOM, so either build unit can
// mount it: the content script appends it directly, the popup wraps it in a
// small React component that mounts this root into a ref'd container.

// smia-api-realignment SA2/SA4: `google` is registered for both lookup
// kinds, so a row is identified by (kind, provider) — not by provider alone
// — and carries a small coloured dot in the provider gutter (SA-14/SA-15).
export type TranslationsBlockKind = "machineTranslation" | "dictionary";

export interface TranslationsBlockCandidate {
  text: string;
  gloss?: string;
}

export type TranslationsBlockCellState =
  | { status: "pending" }
  | { status: "ok"; candidates: TranslationsBlockCandidate[] }
  | { status: "error"; message: string }
  | { status: "empty" }
  | { status: "not-configured" };

// One provider row and the languages it answers for. Every row of the SAME
// (kind, provider) in the same block must list the same languages — the two
// kinds can (and SA-13 requires they do) answer for different language sets,
// which is why this is per-row rather than one flat `providers: string[]` x
// `languages: string[]` grid: a language with no applicable row for a given
// (kind, provider) simply never gets a cell for it, instead of showing an
// eternally-pending placeholder for a lookup that was never requested.
export interface TranslationsBlockRow {
  kind: TranslationsBlockKind;
  provider: string;
  languages: string[];
}

export interface TranslationsBlockOptions {
  // D4: the hovered text is NOT repeated inside the block — the cursor is on
  // the word and the note surfaces carry it in their own text field — so the
  // block is given only what it renders. The union of every row's own
  // `languages` defines which bands exist, in this order.
  languages: string[];
  rows: TranslationsBlockRow[];
}

/** Convenience for the simple, single-kind callers (note surfaces — SA2's
 * Impact list scopes the two-kind matrix to the hover tooltip only): every
 * provider answers for every language, all under one kind. */
export function uniformRows(kind: TranslationsBlockKind, providers: string[], languages: string[]): TranslationsBlockRow[] {
  return providers.map((provider) => ({ kind, provider, languages }));
}

export interface TranslationsBlockFallbackHandle {
  setCell(language: string, state: TranslationsBlockCellState): void;
}

export interface TranslationsBlockHandle {
  root: HTMLElement;
  setCell(kind: TranslationsBlockKind, provider: string, language: string, state: TranslationsBlockCellState): void;
  collapseToFallback(label: string): TranslationsBlockFallbackHandle;
  setWaiting(message: string): void;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

// smia-api-realignment SA2/SA8: `google` is registered for both kinds, so a
// cell is keyed by (kind, provider, language) — provider alone is no longer
// unique.
function cellKey(kind: TranslationsBlockKind, provider: string, language: string): string {
  return `${kind}|${provider}|${language}`;
}

// "[verb] å komme i vei" → tagged part-of-speech + the sense itself, same
// split the mockup uses.
function buildGloss(text: string): HTMLSpanElement {
  const gloss = el("span", "tt-gloss");
  const match = /^\[([^\]]+)\]\s*(.*)$/.exec(text);
  if (match) {
    gloss.appendChild(el("span", "pos", match[1]));
    gloss.appendChild(document.createTextNode(` · ${match[2]}`));
  } else {
    gloss.textContent = text;
  }
  return gloss;
}

function renderStack(stack: HTMLElement, state: TranslationsBlockCellState): void {
  stack.replaceChildren();

  if (state.status === "ok") {
    if (state.candidates.length === 0) {
      const chip = el("div", "tt-chip state");
      chip.appendChild(el("span", "tt-note", "no match"));
      stack.appendChild(chip);
      return;
    }
    state.candidates.forEach((candidate, index) => {
      const chip = el("div", `tt-chip${index ? " sub" : ""}`);
      chip.appendChild(el("span", `tt-cand${index ? " sub" : ""}`, candidate.text));
      if (candidate.gloss) chip.appendChild(buildGloss(candidate.gloss));
      stack.appendChild(chip);
    });
    return;
  }

  if (state.status === "pending") {
    const chip = el("div", "tt-chip state");
    chip.appendChild(el("span", "tt-sk"));
    stack.appendChild(chip);
    return;
  }

  if (state.status === "error") {
    const chip = el("div", "tt-chip err");
    chip.appendChild(el("span", "tt-err", state.message));
    stack.appendChild(chip);
    return;
  }

  if (state.status === "not-configured") {
    const chip = el("div", "tt-chip state");
    chip.appendChild(el("span", "tt-warn", "not configured"));
    stack.appendChild(chip);
    return;
  }

  // empty
  const chip = el("div", "tt-chip state");
  chip.appendChild(el("span", "tt-note", "no match"));
  stack.appendChild(chip);
}

// SA4/SA-14/SA-15: a small coloured dot in the provider gutter — blue for a
// machine rendering, yellow for a dictionary entry. No letters, no box, no
// legend; sized via the same calc()-against-`--tt-scale` idiom as every
// other metric (translationsBlock.css), never a fixed px.
function buildProviderLabel(kind: TranslationsBlockKind, provider: string): HTMLSpanElement {
  const label = el("span", "tt-prov");
  label.appendChild(el("span", `kd ${kind === "dictionary" ? "dict" : "mt"}`));
  label.appendChild(document.createTextNode(provider));
  return label;
}

function buildRows(rows: TranslationsBlockRow[], languages: string[], stacks: Map<string, HTMLElement>): HTMLElement[] {
  return languages.map((language) => {
    const band = el("div", "tt-band");

    const bl = el("div", "tt-bl");
    bl.appendChild(el("span", "tt-lang", language));
    band.appendChild(bl);

    const bandRows = el("div", "tt-rows");
    // A row only exists in bands for the languages it was configured to
    // answer for (TranslationsBlockRow.languages) — so turning dictionary
    // off, or giving the two kinds different target languages (SA-13),
    // never leaves an eternally-pending placeholder for a lookup that was
    // never requested.
    rows.filter((row) => row.languages.includes(language)).forEach(({ kind, provider }) => {
      const row = el("div", "tt-prow");
      row.appendChild(buildProviderLabel(kind, provider));

      const stack = el("div", "tt-stack");
      renderStack(stack, { status: "pending" });
      stacks.set(cellKey(kind, provider, language), stack);

      row.appendChild(stack);
      bandRows.appendChild(row);
    });

    band.appendChild(bandRows);
    return band;
  });
}

export function createTranslationsBlock(options: TranslationsBlockOptions): TranslationsBlockHandle {
  // No sizing is written here: the surface that mounts the block owns it —
  // applyTooltipSizing() where the block is the tooltip, and the single
  // `.ns-ref .tt` rule where it is nested in a note surface
  // (sizing-and-surface-fixes D2/T1). An inline --tt-max here would beat
  // that rule by specificity and strand the note surfaces at a fixed width.
  const root = el("div", "tt tt-h");

  const bandsHost = el("div");
  root.appendChild(bandsHost);

  const stacks = new Map<string, HTMLElement>();
  let fallbackStacks: Map<string, HTMLElement> | null = null;

  function mountBands(rows: TranslationsBlockRow[]) {
    bandsHost.replaceChildren();
    stacks.clear();
    buildRows(rows, options.languages, stacks).forEach((band) => bandsHost.appendChild(band));
  }

  mountBands(options.rows);

  return {
    root,
    setCell(kind, provider, language, state) {
      const stack = stacks.get(cellKey(kind, provider, language));
      if (stack) renderStack(stack, state);
    },
    collapseToFallback(label: string): TranslationsBlockFallbackHandle {
      if (!fallbackStacks) {
        // T2: the fallback tag used to live in the deleted header row. It now
        // sits in a status strip BELOW the last band, which exists only when
        // there is a state to report — so a normal tooltip starts and ends on
        // a language band, and the fallback is still stated without
        // interaction (H2).
        const foot = el("div", "tt-foot");
        foot.appendChild(el("span", "tt-fb", "smia unreachable"));
        root.appendChild(foot);

        // The fallback only ever replaces machine translation (D5's local
        // google fallback has no dictionary equivalent — see
        // TranslationCore.resolveDictionaryCell).
        fallbackStacks = new Map<string, HTMLElement>();
        bandsHost.replaceChildren();
        buildRows(uniformRows("machineTranslation", [label], options.languages), options.languages, fallbackStacks)
          .forEach((band) => bandsHost.appendChild(band));
      }
      const fallback = fallbackStacks;
      return {
        setCell(language: string, state: TranslationsBlockCellState) {
          const stack = fallback.get(cellKey("machineTranslation", label, language));
          if (stack) renderStack(stack, state);
        },
      };
    },
    setWaiting(message: string) {
      bandsHost.replaceChildren();
      stacks.clear();
      bandsHost.appendChild(el("div", "tt-waiting", message));
    },
  };
}
