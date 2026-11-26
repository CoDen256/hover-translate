import { FC, useCallback, useEffect, useId, useRef, useState } from "react";

import { computeWaveformPeaks } from "../lib/trimAudio.ts";

const BUCKET_COUNT = 160;
const CANVAS_HEIGHT = 66;

function formatSeconds(ms: number): string {
  return (ms / 1000).toFixed(1);
}

interface SliceSelectorProps {
  audio: Blob;
  durationMs: number;
  onChange: (startMs: number, endMs: number) => void;
}

// Design T4/6.1-6.3: a waveform in a 380-550px column, drag handles plus
// numeric in/out fields defaulting to the full extent (A18), the
// unselected remainder shown hatched, and a selection-only playhead (A19).
//
// sizing-and-surface-fixes 7.2: restyled onto the `ns-*`/`aud-*` language of
// audioSurface.css — the behaviour below (160-bucket decoded waveform, the
// two range handles, the numeric in/out fields, the full-extent default, the
// selection-only preview, the trim warning) is unchanged.
export const SliceSelector: FC<SliceSelectorProps> = ({ audio, durationMs, onChange }) => {
  const [peaks, setPeaks] = useState<number[] | null>(null);
  const [startMs, setStartMs] = useState(0);
  const [endMs, setEndMs] = useState(durationMs);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const [playingSelection, setPlayingSelection] = useState(false);
  const uid = useId();

  useEffect(() => {
    let cancelled = false;
    computeWaveformPeaks(audio, BUCKET_COUNT).then((result) => {
      if (!cancelled) setPeaks(result);
    }).catch(() => setPeaks([]));
    return () => { cancelled = true; };
  }, [audio]);

  useEffect(() => {
    setStartMs(0);
    setEndMs(durationMs);
  }, [durationMs]);

  useEffect(() => {
    onChange(startMs, endMs);
  }, [startMs, endMs, onChange]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !peaks) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;
    ctx.clearRect(0, 0, width, height);

    const barWidth = width / peaks.length;
    const selStartX = (startMs / durationMs) * width;
    const selEndX = (endMs / durationMs) * width;

    peaks.forEach((peak, i) => {
      const x = i * barWidth;
      const barHeight = Math.max(2, peak * height);
      const inSelection = x >= selStartX && x <= selEndX;
      ctx.fillStyle = inSelection ? "#136a7c" : "rgba(108, 127, 130, 0.35)";
      ctx.fillRect(x, (height - barHeight) / 2, Math.max(1, barWidth - 1), barHeight);
    });

    // hatched remainder overlay, outside the selection (A21)
    ctx.save();
    ctx.fillStyle = "rgba(169, 51, 43, 0.08)";
    if (selStartX > 0) ctx.fillRect(0, 0, selStartX, height);
    if (selEndX < width) ctx.fillRect(selEndX, 0, width - selEndX, height);
    ctx.restore();
  }, [peaks, startMs, endMs, durationMs]);

  const handleStartField = useCallback((value: string) => {
    const ms = Math.max(0, Math.min(endMs - 100, Math.round(parseFloat(value || "0") * 1000)));
    if (!Number.isNaN(ms)) setStartMs(ms);
  }, [endMs]);

  const handleEndField = useCallback((value: string) => {
    const ms = Math.min(durationMs, Math.max(startMs + 100, Math.round(parseFloat(value || "0") * 1000)));
    if (!Number.isNaN(ms)) setEndMs(ms);
  }, [startMs, durationMs]);

  const playSelection = useCallback(() => {
    if (!audioElRef.current) {
      audioElRef.current = new Audio(URL.createObjectURL(audio));
    }
    const el = audioElRef.current;
    el.currentTime = startMs / 1000;
    el.play();
    setPlayingSelection(true);

    const onTimeUpdate = () => {
      if (el.currentTime * 1000 >= endMs) {
        el.pause();
        setPlayingSelection(false);
        el.removeEventListener("timeupdate", onTimeUpdate);
      }
    };
    el.addEventListener("timeupdate", onTimeUpdate);
  }, [audio, startMs, endMs]);

  const isTrimmed = startMs > 0 || endMs < durationMs;

  return (
    <div className="aud-slice">
      <canvas
        ref={canvasRef}
        className="aud-wave"
        width={520}
        height={CANVAS_HEIGHT}
      />
      <div className="aud-handles">
        <input
          type="range"
          aria-label="Slice start"
          min={0}
          max={durationMs}
          value={startMs}
          onChange={(e) => setStartMs(Math.min(Number(e.target.value), endMs - 100))}
        />
        <input
          type="range"
          aria-label="Slice end"
          min={0}
          max={durationMs}
          value={endMs}
          onChange={(e) => setEndMs(Math.max(Number(e.target.value), startMs + 100))}
        />
      </div>
      <div className="aud-tcrow">
        <span className="aud-tcfield">
          <label htmlFor={`${uid}-in`}>in</label>
          <input
            id={`${uid}-in`}
            value={formatSeconds(startMs)}
            onChange={(e) => handleStartField(e.target.value)}
          />
        </span>
        <span className="aud-tcfield">
          <label htmlFor={`${uid}-out`}>out</label>
          <input
            id={`${uid}-out`}
            value={formatSeconds(endMs)}
            onChange={(e) => handleEndField(e.target.value)}
          />
        </span>
        <span className="aud-dur">
          {formatSeconds(endMs - startMs)}s {isTrimmed ? "slice" : "· whole"}
        </span>
      </div>
      <div className="aud-sendbar">
        <button type="button" className="ns-btn" onClick={playSelection} disabled={playingSelection}>
          Play selection
        </button>
      </div>
      {isTrimmed && (
        <div className="aud-warn">
          <span aria-hidden="true">⚠</span>
          <span>
            <b>Only the selected {formatSeconds(endMs - startMs)}s will be kept</b> — the rest is
            discarded on send.
          </span>
        </div>
      )}
    </div>
  );
};
