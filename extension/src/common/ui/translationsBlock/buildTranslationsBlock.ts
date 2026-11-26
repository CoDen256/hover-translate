// The band-and-chip translations block, shared verbatim between the
// content-script tooltip and the popup's note surfaces (design D2/D3 of
// capture-and-tooltip-ux). Framework-agnostic DOM, so either build unit can
// mount it: the content script appends it directly, the popup wraps it in a
// small React component that mounts this root into a ref'd container.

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

export interface TranslationsBlockOptions {
  // D4: the hovered text is NOT repeated inside the block — the cursor is on
  // the word and the note surfaces carry it in their own text field — so the
  // block is given only what it renders.
  languages: string[];
  providers: string[];
}

export interface TranslationsBlockFallbackHandle {
  setCell(language: string, state: TranslationsBlockCellState): void;
}

export interface TranslationsBlockHandle {
  root: HTMLElement;
  setCell(provider: string, language: string, state: TranslationsBlockCellState): void;
  collapseToFallback(label: string): TranslationsBlockFallbackHandle;
  setWaiting(message: string): void;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function cellKey(provider: string, language: string): string {
  return `${provider}|${language}`;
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

function buildRows(providers: string[], languages: string[], stacks: Map<string, HTMLElement>): HTMLElement[] {
  return languages.map((language) => {
    const band = el("div", "tt-band");

    const bl = el("div", "tt-bl");
    bl.appendChild(el("span", "tt-lang", language));
    band.appendChild(bl);

    const rows = el("div", "tt-rows");
    providers.forEach((provider) => {
      const row = el("div", "tt-prow");
      row.appendChild(el("span", "tt-prov", provider));

      const stack = el("div", "tt-stack");
      renderStack(stack, { status: "pending" });
      stacks.set(cellKey(provider, language), stack);

      row.appendChild(stack);
      rows.appendChild(row);
    });

    band.appendChild(rows);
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

  function mountBands(providers: string[]) {
    bandsHost.replaceChildren();
    stacks.clear();
    buildRows(providers, options.languages, stacks).forEach((band) => bandsHost.appendChild(band));
  }

  mountBands(options.providers);

  return {
    root,
    setCell(provider, language, state) {
      const stack = stacks.get(cellKey(provider, language));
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

        fallbackStacks = new Map<string, HTMLElement>();
        bandsHost.replaceChildren();
        buildRows([label], options.languages, fallbackStacks).forEach((band) => bandsHost.appendChild(band));
      }
      const fallback = fallbackStacks;
      return {
        setCell(language: string, state: TranslationsBlockCellState) {
          const stack = fallback.get(cellKey(label, language));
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
