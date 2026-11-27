/**
 * Defines how a specific website exposes its subtitle DOM.
 * Implement this interface and register it in SiteAdapterRegistry to add
 * support for a new site without touching any existing code.
 */
export interface ISiteAdapter {
  /** Human-readable name, used in logs and debug output. */
  readonly name: string;

  /** CSS selector for the outermost subtitle container (what MutationObserver watches). */
  readonly captionContainerSelector: string;

  /** CSS selector for the element that wraps an individual caption line/window. */
  readonly captionWindowSelector: string;

  /** CSS selector for a single caption text segment (words are split inside these). */
  readonly captionSegmentSelector: string;

  /** Returns true when this adapter should handle the current page. */
  isMatch(): boolean;

  /**
   * Returns the element used to constrain tooltip positioning (width + horizontal clamp).
   * Typically the player container. Does NOT require a <video> element.
   */
  getBoundingContainer(): Element | null;

  /**
   * Optional: returns the element whose computed styles are used to inherit
   * font/colour/size for the tooltip when "use site settings" is on.
   * Defaults to querying captionSegmentSelector if not implemented.
   */
  getStyleReferenceElement?(): HTMLElement | null;

  /**
   * Optional: site-specific CSS injected as a <style> tag when this adapter
   * is active. Use for overrides that only make sense on this site (e.g.
   * pointer-events fixes, hit-box padding). Keeps shared styles.css clean.
   */
  readonly styles?: string;

  /**
   * Optional: when true, MutationObserverService will call updateCaptionWindowSize()
   * after splitting caption segments. Only needed for sites (e.g. YouTube) where the
   * caption window has no explicit width and needs to be measured from its content.
   * Sites that manage their own container width (Netflix, Cineby) should leave this
   * unset (defaults to false) to avoid overriding their layout.
   */
  readonly manageCaptionWindowWidth?: boolean;

  /**
   * Optional: when true, word hover is detected via document-level pointermove
   * + elementsFromPoint instead of pointerenter/leave on individual spans.
   * Use on sites (e.g. Netflix) where a transparent overlay intercepts pointer
   * events before they reach subtitle spans.
   */
  readonly usePointerDelegation?: boolean;

  /**
   * Optional: returns the <video> element this adapter's captions belong to.
   * Defaults to `document.querySelector("video")`.
   *
   * Override when the player keeps its video somewhere a plain document query
   * can't reach — e.g. inside an open shadow root — otherwise hover-to-pause
   * silently does nothing because the controller finds no video at all.
   */
  getVideoElement?(): HTMLVideoElement | null;

  /**
   * Optional: returns this page's video id for capture provenance
   * (stabbur-capture spec). A timecode asserts provenance only — it never
   * implies audio was captured. Sites with no stable per-video id (or
   * where it isn't needed) leave this unset.
   */
  getVideoId?(): string | null;
}