// CSS classes
export const TOOLTIP_CLASS = "custom-tooltip";
export const NOTIFICATION_TOOLTIP_CLASS = "custom-notification-tooltip";
export const TOOLTIP_WORD_CLASS = "custom-tooltip-word";
export const TOOLTIP_SELECTED_WORD_CLASS = "custom-tooltip-word-selected";

// YouTube classes
export const CAPTION_WINDOW_CONTAINER = "ytp-caption-window-container";
export const CAPTION_WINDOW = "caption-window";
export const CAPTION_SEGMENT = "ytp-caption-segment";

// Marks the inline capture surface's shadow host. Needed because
// `document.elementsFromPoint` sees THROUGH a shadow host, so a delegated
// document-level click handler would otherwise find a word span underneath
// the open surface and reopen it, discarding whatever was typed.
export const CAPTURE_SURFACE_HOST_ATTR = "data-ht-capture-surface";

// Marks the Forvo audio surface's shadow host, for the same
// elementsFromPoint-sees-through-shadow-DOM reason as above — an outside
// click handler must be able to recognise "this click landed on my own
// surface" and not treat it as a dismissal.
export const FORVO_AUDIO_SURFACE_HOST_ATTR = "data-ht-forvo-audio-surface";

// Data attributes keys
export const DATA_ATTRIBUTES = {
  INDEX: "data-index",
};
