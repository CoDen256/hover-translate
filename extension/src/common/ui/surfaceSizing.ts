// The one place the four appearance values are ranged, clamped, migrated and
// turned into the CSS custom properties the two surfaces read
// (sizing-and-surface-fixes D1/D2/T1). Shared by the content script, the
// background's migration and the popup's Customize page, so there is exactly
// one definition of "13px / 400px" and of what a scale means.
//
// The contract, per surface:
//   --tt-fs / --ns-fs      the configured px, used VERBATIM as the base
//                          font-size (a configured 14px must measure 14px)
//   --tt-scale / --ns-scale unitless, = configured / 13; every other size
//                          and every metric is calc(<px base> * scale)
//   --tt-max / --ns-w      the configured width

import { LegacyTooltipSize, TooltipTheme } from "../types/settings.ts";

export const SURFACE_TEXT_SIZE = { min: 11, max: 32, step: 1, default: 13 } as const;
export const SURFACE_WIDTH = { min: 320, max: 900, step: 10, default: 400 } as const;

// Scale 1 is the 13px baseline every px literal in the two stylesheets was
// authored against, so scale 1 reproduces today's rendering exactly.
export const SURFACE_SCALE_BASE = 13;

// A multi-word hover was clamped at 520px while a single word was clamped at
// 400px. Keeping that as a ratio of the configured width preserves both at
// the default and keeps the phrase clamp proportional once the width moves.
export const WIDE_TOOLTIP_FACTOR = 520 / 400;

// T4: the three named steps map onto the px sizes they actually rendered at,
// rather than being discarded — an operator who chose Large keeps a large
// tooltip instead of being silently reset.
export const LEGACY_SIZE_PX: Record<LegacyTooltipSize, number> = {
  small: 11,
  medium: 13,
  large: 16,
};

function clampTo(range: { min: number; max: number; default: number }, value: unknown): number {
  const numeric = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(numeric)) return range.default;
  return Math.min(range.max, Math.max(range.min, Math.round(numeric)));
}

export function clampTextSize(value: unknown): number {
  return clampTo(SURFACE_TEXT_SIZE, value);
}

export function clampWidth(value: unknown): number {
  return clampTo(SURFACE_WIDTH, value);
}

export function surfaceScale(textSize: number): number {
  return clampTextSize(textSize) / SURFACE_SCALE_BASE;
}

function legacyNamedSize(raw: Record<string, unknown>): LegacyTooltipSize | null {
  const size = raw.size;
  return typeof size === "string" && size in LEGACY_SIZE_PX ? size as LegacyTooltipSize : null;
}

// Accepts anything storage may hold — the current four-field shape, the
// named-step shape, the pre-Package-1 eight-field theme, a partially written
// object, or nothing — and always returns four in-range numbers. Every
// runtime reader goes through this, so a stale or out-of-range stored value
// can never reach a surface (S16).
export function normalizeTooltipTheme(raw: unknown): TooltipTheme {
  const fallback: TooltipTheme = {
    tooltipTextSize: SURFACE_TEXT_SIZE.default,
    tooltipWidth: SURFACE_WIDTH.default,
    noteTextSize: SURFACE_TEXT_SIZE.default,
    noteWidth: SURFACE_WIDTH.default,
  };

  if (!raw || typeof raw !== "object") return fallback;
  const record = raw as Record<string, unknown>;

  // The eight-field YouTube-mirroring theme carries no size this change can
  // use, so it still resolves to the defaults (design D1/T6 precedent).
  if ("useYouTubeSettings" in record && !("tooltipTextSize" in record)) return fallback;

  // The legacy named step only wins when storage carries no modern field —
  // a shape holding both (`{size: "large", tooltipTextSize: 24, ...}`) must
  // resolve to its four current values, not be reset to the named step's px.
  const named = "tooltipTextSize" in record || "tooltipWidth" in record
    || "noteTextSize" in record || "noteWidth" in record
    ? null
    : legacyNamedSize(record);
  if (named) {
    const px = LEGACY_SIZE_PX[named];
    return { ...fallback, tooltipTextSize: px, noteTextSize: px };
  }

  return {
    tooltipTextSize: clampTextSize(record.tooltipTextSize ?? fallback.tooltipTextSize),
    tooltipWidth: clampWidth(record.tooltipWidth ?? fallback.tooltipWidth),
    noteTextSize: clampTextSize(record.noteTextSize ?? fallback.noteTextSize),
    noteWidth: clampWidth(record.noteWidth ?? fallback.noteWidth),
  };
}

// True only for the current four-field shape with every field a number —
// what the migration uses to decide whether a rewrite is needed.
export function isCurrentTooltipThemeShape(raw: unknown): raw is TooltipTheme {
  if (!raw || typeof raw !== "object") return false;
  const record = raw as Record<string, unknown>;
  return (["tooltipTextSize", "tooltipWidth", "noteTextSize", "noteWidth"] as const)
    .every((key) => typeof record[key] === "number" && Number.isFinite(record[key] as number));
}

export function isDefaultTooltipTheme(theme: TooltipTheme): boolean {
  return theme.tooltipTextSize === SURFACE_TEXT_SIZE.default
    && theme.noteTextSize === SURFACE_TEXT_SIZE.default
    && theme.tooltipWidth === SURFACE_WIDTH.default
    && theme.noteWidth === SURFACE_WIDTH.default;
}

// The tooltip's clamp. `wide` keeps the phrase/word distinction the tooltip
// has always drawn, as a ratio of the configured width — but never wider than
// the top of the range the width control advertises, so the widened clamp can
// neither exceed `SURFACE_WIDTH.max` nor overshoot a viewport (S4). At the
// default this still yields 520px for a phrase and 400px for a word (S3).
export function tooltipMaxWidth(theme: TooltipTheme, wide = false): number {
  const width = clampWidth(theme.tooltipWidth);
  if (!wide) return width;
  return Math.min(SURFACE_WIDTH.max, Math.round(width * WIDE_TOOLTIP_FACTOR));
}

export function noteSurfaceWidth(theme: TooltipTheme): number {
  return clampWidth(theme.noteWidth);
}

// Applies the block's sizing where the block IS the tooltip.
export function applyTooltipSizing(
  root: { style: CSSStyleDeclaration },
  theme: TooltipTheme,
  options: { wide?: boolean } = {},
): void {
  const textSize = clampTextSize(theme.tooltipTextSize);
  root.style.setProperty("--tt-fs", `${textSize}px`);
  root.style.setProperty("--tt-scale", String(surfaceScale(textSize)));
  root.style.setProperty("--tt-max", `${tooltipMaxWidth(theme, options.wide)}px`);
}

// Applies a note surface's sizing to its `.ns` root. The nested translations
// block picks it up through the single `.ns-ref .tt` rule in noteSurface.css
// — nothing else has to be told about the block.
export function applyNoteSurfaceSizing(
  root: { style: CSSStyleDeclaration },
  theme: TooltipTheme,
): void {
  const textSize = clampTextSize(theme.noteTextSize);
  root.style.setProperty("--ns-fs", `${textSize}px`);
  root.style.setProperty("--ns-scale", String(surfaceScale(textSize)));
  root.style.setProperty("--ns-w", `${noteSurfaceWidth(theme)}px`);
}
