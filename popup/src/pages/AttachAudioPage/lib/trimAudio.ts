// Moved to extension/src/common/audio/trimAudio.ts (segment-recording) so
// the offscreen document — which also needs to trim a recorded clip, for a
// bounded take's selection — can share the exact same decode/slice/encode
// logic instead of a second copy drifting from this one.
export { trimAudioBlob, computeWaveformPeaks } from "@shared/audio/trimAudio.ts";
