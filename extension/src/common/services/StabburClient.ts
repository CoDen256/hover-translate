import { BackendConfigService } from "./backendConfigService.ts";
import {
  CreateCaptureParams,
  CreateNoteParams,
  StabburCapture,
  StabburNote,
  StabburNotConfiguredError,
} from "../types/stabbur.ts";

export class StabburClient {
  constructor(
    private readonly backendConfigService: BackendConfigService = new BackendConfigService(),
  ) {}

  private async authorizedFetch(path: string, init: RequestInit = {}): Promise<Response> {
    const config = await this.backendConfigService.get();
    if (!this.backendConfigService.isConfigured(config)) {
      throw new StabburNotConfiguredError();
    }

    const url = `${this.backendConfigService.stabburBaseUrl(config)}${path}`;
    const headers = new Headers(init.headers);
    // Basic, not Bearer — see BackendConfigService.authorizationHeader. The
    // credential is the same operator credential smia is reached with; the
    // INDEPENDENCE that matters is per-service availability (a stabbur outage
    // must not touch translation), not per-service secrets.
    headers.set("Authorization", this.backendConfigService.authorizationHeader(config));

    return fetch(url, { ...init, headers });
  }

  /**
   * Does stabbur answer, with this credential?
   *
   * Deliberately its OWN method rather than folded into a single "test the
   * backend" call: stabbur (capture) and smia (translation) are separate
   * failure domains behind one gateway, and the operator must be able to see
   * one reported down while the other reports OK. A combined check would
   * report "backend down" for a half outage and hide which half.
   *
   * `/api/settings` is used because stabbur has no health route of its own and
   * this is its cheapest authenticated GET.
   */
  public async testConnection(): Promise<{ ok: boolean; error?: string }> {
    try {
      const response = await this.authorizedFetch("/api/settings");
      if (!response.ok) {
        return { ok: false, error: `stabbur returned ${response.status}` };
      }
      return { ok: true };
    } catch (error) {
      if (error instanceof StabburNotConfiguredError) {
        return { ok: false, error: "stabbur is not configured" };
      }
      return { ok: false, error: (error as Error)?.message ?? "request failed" };
    }
  }

  private async parseJsonOrThrow<T>(response: Response): Promise<T> {
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      throw new Error(body?.error ?? `stabbur request failed with status ${response.status}`);
    }
    return response.json() as Promise<T>;
  }

  public async createNote(params: CreateNoteParams): Promise<StabburNote> {
    const response = await this.authorizedFetch("/api/notes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ origin: "manual", ...params }),
    });
    return this.parseJsonOrThrow<StabburNote>(response);
  }

  public async createCapture(
    params: CreateCaptureParams,
    timeoutMs?: number,
  ): Promise<{ capture: StabburCapture; note: StabburNote }> {
    const response = await this.authorizedFetch("/api/captures", {
      method: "POST",
      signal: timeoutMs ? AbortSignal.timeout(timeoutMs) : undefined,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(params),
    });
    return this.parseJsonOrThrow<{ capture: StabburCapture; note: StabburNote }>(response);
  }

  public async uploadBlob(audio: Blob, timeoutMs?: number): Promise<{ sha256: string }> {
    const formData = new FormData();
    formData.append("audio", audio);
    const response = await this.authorizedFetch("/blobs", {
      method: "POST",
      signal: timeoutMs ? AbortSignal.timeout(timeoutMs) : undefined,
      body: formData,
    });
    return this.parseJsonOrThrow<{ sha256: string }>(response);
  }

  public async patchNote(noteId: string, patch: Partial<StabburNote>): Promise<StabburNote> {
    const response = await this.authorizedFetch(`/api/notes/${noteId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    return this.parseJsonOrThrow<StabburNote>(response);
  }

  public async listUnattachedCaptures(): Promise<StabburCapture[]> {
    const response = await this.authorizedFetch("/api/captures?unattached=true");
    return this.parseJsonOrThrow<StabburCapture[]>(response);
  }

  public async listAuthoringNotes(query: { status?: string; q?: string } = {}): Promise<StabburNote[]> {
    const params = new URLSearchParams();
    if (query.status) params.set("status", query.status);
    if (query.q) params.set("q", query.q);
    const qs = params.toString();
    const response = await this.authorizedFetch(`/api/notes/authoring${qs ? `?${qs}` : ""}`);
    return this.parseJsonOrThrow<StabburNote[]>(response);
  }

  /**
   * youtube-cookie-sync: pushes a Netscape-format cookie-jar body to the
   * companion ytdlp-client-unification endpoint (tun repo), replacing the
   * cookies file both shadow and stabbur's yt-dlp captures read. Reuses
   * this same authorizedFetch/credential — no separate token for this
   * feature.
   */
  public async syncYoutubeCookies(cookieJar: string): Promise<void> {
    const response = await this.authorizedFetch("/api/enrich/manual-link/youtube-cookies", {
      method: "POST",
      headers: { "Content-Type": "text/plain" },
      body: cookieJar,
    });
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      throw new Error(body?.error ?? `stabbur rejected the cookie sync with status ${response.status}`);
    }
  }
}
