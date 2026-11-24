import { FC, useCallback, useEffect, useRef, useState } from "react";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import TextField from "@mui/material/TextField";
import Button from "@mui/material/Button";
import Alert from "@mui/material/Alert";

import { computeWaveformPeaks } from "../lib/trimAudio.ts";

const BUCKET_COUNT = 160;
const CANVAS_HEIGHT = 56;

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
export const SliceSelector: FC<SliceSelectorProps> = ({ audio, durationMs, onChange }) => {
  const [peaks, setPeaks] = useState<number[] | null>(null);
  const [startMs, setStartMs] = useState(0);
  const [endMs, setEndMs] = useState(durationMs);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const [playingSelection, setPlayingSelection] = useState(false);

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
    <Stack spacing={1}>
      <canvas
        ref={canvasRef}
        width={520}
        height={CANVAS_HEIGHT}
        style={{ width: "100%", maxWidth: 520, height: CANVAS_HEIGHT, borderRadius: 4, background: "rgba(0,0,0,0.03)" }}
      />
      <Stack direction="row" spacing={1} alignItems="center">
        <input
          type="range"
          min={0}
          max={durationMs}
          value={startMs}
          onChange={(e) => setStartMs(Math.min(Number(e.target.value), endMs - 100))}
          style={{ flex: 1 }}
        />
        <input
          type="range"
          min={0}
          max={durationMs}
          value={endMs}
          onChange={(e) => setEndMs(Math.max(Number(e.target.value), startMs + 100))}
          style={{ flex: 1 }}
        />
      </Stack>
      <Stack direction="row" spacing={2} alignItems="center">
        <TextField
          size="small"
          label="Start (s)"
          value={formatSeconds(startMs)}
          onChange={(e) => handleStartField(e.target.value)}
          sx={{ width: 100 }}
        />
        <TextField
          size="small"
          label="End (s)"
          value={formatSeconds(endMs)}
          onChange={(e) => handleEndField(e.target.value)}
          sx={{ width: 100 }}
        />
        <Typography variant="body2" color="text.secondary">
          {formatSeconds(endMs - startMs)}s selected
        </Typography>
        <Button size="small" variant="text" onClick={playSelection} disabled={playingSelection}>
          Play selection
        </Button>
      </Stack>
      {isTrimmed && (
        <Alert severity="warning" sx={{ paddingY: 0 }}>
          Only the selected {formatSeconds(endMs - startMs)}s will be kept — the rest is discarded on send.
        </Alert>
      )}
    </Stack>
  );
};
