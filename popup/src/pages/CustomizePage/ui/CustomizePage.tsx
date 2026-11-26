import { FC, useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNotifications } from "@toolpad/core/useNotifications";

import { Page } from "@/shared/ui/Page/Page.tsx";
import { useStorage } from "@/shared/lib/hooks/useStorage.ts";
import { TooltipTheme } from "@shared/types/settings.ts";
import { defaultTooltipTheme } from "@shared/consts/defaultValues.ts";
import {
  isDefaultTooltipTheme,
  normalizeTooltipTheme,
  SURFACE_TEXT_SIZE,
  SURFACE_WIDTH,
  tooltipMaxWidth,
} from "@shared/ui/surfaceSizing.ts";

import { SizeSlider } from "./SizeSlider.tsx";
import { PreviewWell } from "./PreviewWell.tsx";
import { TooltipPreview } from "./TooltipPreview.tsx";
import { NoteSurfacePreview } from "./NoteSurfacePreview.tsx";
import { CustomizeFormSkeleton } from "./skeletons/CustomizeFormSkeleton.tsx";

import "@shared/ui/translationsBlock/translationsBlock.css";
import "@shared/ui/noteSurface/noteSurface.css";
import "./customizePage.css";

// Four sliders in two independent groups (D1): the tooltip is read at a
// distance over video, the note surfaces up close while typing, so one value
// cannot serve both. Each group previews its own surface live, driven by the
// same custom properties the real surfaces read (D2).
const SAVE_DEBOUNCE_MS = 200;

const CustomizePage: FC = () => {
  const { t } = useTranslation("customize");
  const { get, set } = useStorage();
  const notifications = useNotifications();

  const [theme, setTheme] = useState<TooltipTheme>(defaultTooltipTheme);
  const [loading, setLoading] = useState<boolean>(true);
  const saveHandle = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let cancelled = false;
    // Whatever storage holds — four fields, a legacy named step, the
    // eight-field theme, an out-of-range number — resolves to four in-range
    // values before it reaches a control (S16).
    get<unknown>("tooltipTheme", "sync")
      .then((stored) => {
        if (!cancelled) setTheme(normalizeTooltipTheme(stored));
      })
      .catch((error) => {
        const message = "Failed to get tooltipTheme";
        notifications.show(message, { severity: "error", autoHideDuration: 5000 });
        console.error(message, error);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, [get, notifications]);

  const persist = useCallback((next: TooltipTheme) => {
    set<TooltipTheme>("tooltipTheme", next, "sync").catch((error) => {
      const message = "Failed to save tooltipTheme";
      notifications.show(message, { severity: "error", autoHideDuration: 5000 });
      console.error(message, error);
    });
  }, [notifications, set]);

  // The previews follow the slider immediately; storage is written on a short
  // debounce so dragging does not issue a write per pixel.
  const update = useCallback((patch: Partial<TooltipTheme>) => {
    setTheme((current) => {
      const next = normalizeTooltipTheme({ ...current, ...patch });
      if (saveHandle.current) clearTimeout(saveHandle.current);
      saveHandle.current = setTimeout(() => persist(next), SAVE_DEBOUNCE_MS);
      return next;
    });
  }, [persist]);

  const reset = useCallback(() => {
    if (saveHandle.current) clearTimeout(saveHandle.current);
    setTheme(defaultTooltipTheme);
    persist(defaultTooltipTheme);
  }, [persist]);

  useEffect(() => () => {
    if (saveHandle.current) clearTimeout(saveHandle.current);
  }, []);

  if (loading) {
    return (
      <Page title={t("pageTitle")}>
        <CustomizeFormSkeleton />
      </Page>
    );
  }

  const atDefaults = isDefaultTooltipTheme(theme);

  return (
    <Page title={t("pageTitle")}>
      <div className="ns cz">
        <div className="cz-grp">
          <div className="cz-grp__head">
            <span className="cz-grp__name">{t("groups.tooltip.name")}</span>
            <span className="cz-grp__why">{t("groups.tooltip.why")}</span>
          </div>
          <div className="cz-grp__ctrls">
            <SizeSlider
              id="cz-tooltip-text-size"
              label={t("fields.textSize.label")}
              ariaLabel={t("fields.textSize.tooltipAria")}
              unit={t("units.px")}
              value={theme.tooltipTextSize}
              min={SURFACE_TEXT_SIZE.min}
              max={SURFACE_TEXT_SIZE.max}
              step={SURFACE_TEXT_SIZE.step}
              isDefault={theme.tooltipTextSize === SURFACE_TEXT_SIZE.default}
              onChange={(tooltipTextSize) => update({ tooltipTextSize })}
            />
            <SizeSlider
              id="cz-tooltip-width"
              label={t("fields.width.label")}
              ariaLabel={t("fields.width.tooltipAria")}
              unit={t("units.px")}
              value={theme.tooltipWidth}
              min={SURFACE_WIDTH.min}
              max={SURFACE_WIDTH.max}
              step={SURFACE_WIDTH.step}
              isDefault={theme.tooltipWidth === SURFACE_WIDTH.default}
              onChange={(tooltipWidth) => update({ tooltipWidth })}
            />
            <PreviewWell
              label={t("groups.tooltip.previewLabel")}
              naturalWidth={tooltipMaxWidth(theme)}
              revision={`${theme.tooltipTextSize}:${theme.tooltipWidth}`}
            >
              <TooltipPreview theme={theme} />
            </PreviewWell>
          </div>
        </div>

        <div className="cz-grp">
          <div className="cz-grp__head">
            <span className="cz-grp__name">{t("groups.note.name")}</span>
            <span className="cz-grp__why">{t("groups.note.why")}</span>
          </div>
          <div className="cz-grp__ctrls">
            <SizeSlider
              id="cz-note-text-size"
              label={t("fields.textSize.label")}
              ariaLabel={t("fields.textSize.noteAria")}
              unit={t("units.px")}
              value={theme.noteTextSize}
              min={SURFACE_TEXT_SIZE.min}
              max={SURFACE_TEXT_SIZE.max}
              step={SURFACE_TEXT_SIZE.step}
              isDefault={theme.noteTextSize === SURFACE_TEXT_SIZE.default}
              onChange={(noteTextSize) => update({ noteTextSize })}
            />
            <SizeSlider
              id="cz-note-width"
              label={t("fields.width.label")}
              ariaLabel={t("fields.width.noteAria")}
              unit={t("units.px")}
              value={theme.noteWidth}
              min={SURFACE_WIDTH.min}
              max={SURFACE_WIDTH.max}
              step={SURFACE_WIDTH.step}
              isDefault={theme.noteWidth === SURFACE_WIDTH.default}
              onChange={(noteWidth) => update({ noteWidth })}
            />
            <PreviewWell
              label={t("groups.note.previewLabel")}
              naturalWidth={theme.noteWidth}
              revision={`${theme.noteTextSize}:${theme.noteWidth}`}
              paper
            >
              <NoteSurfacePreview theme={theme} />
            </PreviewWell>
          </div>
        </div>

        <div className="cz-resetrow">
          <button
            type="button"
            className="ns-btn"
            title={t("actions.reset.tooltip")}
            disabled={atDefaults}
            onClick={reset}
          >
            {t("actions.reset.text")}
          </button>
          <span className="cz-resetnote">{t("actions.reset.note")}</span>
        </div>

        <p className="cz-reaches">{t("reaches")}</p>
      </div>
    </Page>
  );
};

export default CustomizePage;
