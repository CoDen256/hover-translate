import { FC, useEffect, useRef } from "react";
import { TooltipTheme } from "@shared/types/settings.ts";
import { applyTooltipSizing } from "@shared/ui/surfaceSizing.ts";
import { mountPreviewBlock } from "./previewBlock.ts";

interface TooltipPreviewProps {
  theme: TooltipTheme;
}

// The tooltip as the content script renders it: the real block, under a
// simulated subtitle line, carrying the same three custom properties
// applyTooltipSizing() writes on the live tooltip.
export const TooltipPreview: FC<TooltipPreviewProps> = ({ theme }) => {
  const hostRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!hostRef.current) return;
    rootRef.current = mountPreviewBlock(hostRef.current).root;
  }, []);

  useEffect(() => {
    if (rootRef.current) applyTooltipSizing(rootRef.current, theme);
  }, [theme]);

  return (
    <div aria-hidden="true">
      <div className="cz-vf">Vi må <mark>komme</mark> i vei nå.</div>
      <div ref={hostRef} />
    </div>
  );
};
