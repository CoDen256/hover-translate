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
    if (!this.backendConfigService.isStabburConfigured(config)) {
      throw new StabburNotConfiguredError();
    }

    const url = `${this.backendConfigService.stabburBaseUrl(config)}${path}`;
    const headers = new Headers(init.headers);
    headers.set("Authorization", `Bearer ${config.stabburToken}`);

    return fetch(url, { ...init, headers });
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

  public async createCapture(params: CreateCaptureParams): Promise<{ capture: StabburCapture; note: StabburNote }> {
    const response = await this.authorizedFetch("/api/captures", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(params),
    });
    return this.parseJsonOrThrow<{ capture: StabburCapture; note: StabburNote }>(response);
  }

  public async uploadBlob(audio: Blob): Promise<{ sha256: string }> {
    const formData = new FormData();
    formData.append("audio", audio);
    const response = await this.authorizedFetch("/blobs", {
      method: "POST",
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
}
