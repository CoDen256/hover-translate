// Shared between ForvoAudioSendService (background) and
// ForvoAudioSurfaceService (content) — the response shape for the
// "forvoSendAudioToStabbur" runtime message.
export interface ForvoSendResult {
  ok: true;
  sha256: string;
}

export interface ForvoSendFailure {
  ok: false;
  hop: "forvo" | "stabbur";
  message: string;
}
