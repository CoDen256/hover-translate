import { FC, useEffect, useRef } from "react";
import { TooltipTheme } from "@shared/types/settings.ts";
import { applyNoteSurfaceSizing } from "@shared/ui/surfaceSizing.ts";
import { mountPreviewBlock } from "./previewBlock.ts";

interface NoteSurfacePreviewProps {
  theme: TooltipTheme;
}

// The inline capture popup as the content script renders it: the real
// noteSurface stylesheet, the real block nested in `.ns-ref`, and the same
// three properties applyNoteSurfaceSizing() writes on the live surface — so
// the preview shows the bridging rule working, not an imitation of it.
export const NoteSurfacePreview: FC<NoteSurfacePreviewProps> = ({ theme }) => {
  const rootRef = useRef<HTMLDivElement>(null);
  const blockHostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (blockHostRef.current) mountPreviewBlock(blockHostRef.current);
  }, []);

  useEffect(() => {
    if (rootRef.current) applyNoteSurfaceSizing(rootRef.current, theme);
  }, [theme]);

  return (
    <div className="ns" ref={rootRef} aria-hidden="true">
      <div className="ns-popover">
        <div className="ns-bar">
          <span className="ns-bar__name">hover-translate · capture</span>
          <span className="ns-bar__rule" />
          <span className="ns-bar__lang">Norwegian</span>
        </div>
        <div className="ns-body">
          <div className="ns-field">
            <span className="ns-label">Text</span>
            <div className="ns-readonly">komme i vei</div>
          </div>
          <div className="ns-field">
            <span className="ns-label">Type</span>
            <div className="ns-chips">
              <span className="ns-chip" aria-pressed="true">Word</span>
              <span className="ns-chip" aria-pressed="false">Expression</span>
              <span className="ns-chip" aria-pressed="false">Listening</span>
            </div>
          </div>
          <div className="ns-ref">
            <div className="ns-ref__head">
              <span className="ns-ref__title">Translations (reference only, not saved)</span>
            </div>
            <div ref={blockHostRef} />
          </div>
          <div className="ns-keys">
            <span><kbd>Ctrl</kbd>/<kbd>Cmd</kbd>+<kbd>Enter</kbd> save</span>
            <span><kbd>Esc</kbd> close</span>
          </div>
        </div>
      </div>
    </div>
  );
};
