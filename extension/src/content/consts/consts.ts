// CSS classes
export const TOOLTIP_CLASS = "custom-tooltip";
export const NOTIFICATION_TOOLTIP_CLASS = "custom-notification-tooltip";
export const TOOLTIP_WORD_CLASS = "custom-tooltip-word";
export const TOOLTIP_SELECTED_WORD_CLASS = "custom-tooltip-word-selected";

// The tooltip's one remaining appearance control (design D1): a fixed
// absolute-px scale per size, applied as a modifier class on the shared
// translations block's root. See translationsBlock.css for the overrides.
export const TOOLTIP_SIZE_CLASSES: Record<string, string> = {
  small: "tt-size-sm",
  medium: "tt-size-md",
  large: "tt-size-lg",
};

// YouTube classes
export const CAPTION_WINDOW_CONTAINER = "ytp-caption-window-container";
export const CAPTION_WINDOW = "caption-window";
export const CAPTION_SEGMENT = "ytp-caption-segment";

// Data attributes keys
export const DATA_ATTRIBUTES = {
  INDEX: "data-index",
};
