import { FC, ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

interface PreviewWellProps {
  label: string;
  // The surface's real width in px. A surface wider than the well is scaled
  // down uniformly rather than scrolled: a scroll well would hide exactly the
  // right-hand chips the width slider exists to reveal (design, mockup).
  naturalWidth: number;
  // Any value whose change can alter the preview's height, so the well
  // re-measures. Not rendered.
  revision: unknown;
  paper?: boolean;
  children: ReactNode;
}

export const PreviewWell: FC<PreviewWellProps> = ({
  label,
  naturalWidth,
  revision,
  paper,
  children,
}) => {
  const { t } = useTranslation("customize");
  const stageRef = useRef<HTMLDivElement>(null);
  const scaledRef = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState(1);
  const [height, setHeight] = useState(0);

  const measure = useCallback(() => {
    const stage = stageRef.current;
    const scaled = scaledRef.current;
    if (!stage || !scaled) return;
    const available = stage.clientWidth || stage.getBoundingClientRect().width;
    if (!available) return;
    const factor = Math.min(1, available / naturalWidth);
    setFit(factor);
    setHeight(Math.ceil(scaled.offsetHeight * factor));
  }, [naturalWidth]);

  useEffect(() => {
    measure();
    // A second pass once fonts/layout have settled, so the stage's reserved
    // height matches the scaled content rather than its first-paint guess.
    const raf = requestAnimationFrame(measure);
    return () => cancelAnimationFrame(raf);
  }, [measure, revision]);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || typeof ResizeObserver !== "function") return;
    // Width only: measure() writes the stage's height, so reacting to height
    // would loop.
    let lastWidth = -1;
    const observer = new ResizeObserver((entries) => {
      const width = Math.round(entries[0]?.contentRect.width ?? -1);
      if (width === lastWidth) return;
      lastWidth = width;
      measure();
    });
    observer.observe(stage);
    return () => observer.disconnect();
  }, [measure]);

  const readout = `${naturalWidth}px · ${
    fit >= 0.999 ? t("preview.oneToOne") : t("preview.shownAt", { percent: Math.round(fit * 100) })
  }`;

  return (
    <>
      <div className="cz-previewhead">
        <span className="cz-previewhead__t">{label}</span>
        <span className="cz-previewhead__sep" />
      </div>
      <div className={`cz-well${paper ? " cz-well--paper" : ""}`}>
        <div className="cz-well__stage" ref={stageRef} style={{ height }}>
          <div
            className="cz-well__scaled"
            ref={scaledRef}
            style={{
              "--cz-stage-w": `${naturalWidth}px`,
              "--cz-fit": String(fit),
            } as React.CSSProperties}
          >
            {children}
          </div>
        </div>
      </div>
      <div className="cz-well__meta">
        <span>{t("preview.rendered")}</span>
        <b>{readout}</b>
        <span className="cz-sep" />
      </div>
    </>
  );
};
