import { StabburClient } from "../../common/services/StabburClient.ts";
import { StabburNotConfiguredError } from "../../common/types/stabbur.ts";
import { ForvoSendFailure, ForvoSendResult } from "../../common/types/forvoSend.ts";

// capture-reliability item 14: a content script's `fetch()` is bound by the
// same CORS rules as any page script, so fetching Forvo's mp3 bytes from
// `ForvoAudioSurfaceService` (content script) always fails cross-origin.
// Only a privileged context — the background service worker, covered by
// `host_permissions` — can fetch across origins unrestricted. This service
// does both hops (fetch from Forvo, upload to stabbur) so the two failure
// families stay distinguishable by hop, exactly as the surface needs to
// report them.
export class ForvoAudioSendService {
  private stabburClient = new StabburClient();

  constructor() {
    chrome.runtime.onMessage.addListener(this.handleMessage);
  }

  private handleMessage = (
    message: { action?: string; url?: string },
    _sender: chrome.runtime.MessageSender,
    sendResponse: (response: ForvoSendResult | ForvoSendFailure) => void,
  ): boolean | void => {
    if (message?.action !== "forvoSendAudioToStabbur" || !message.url) return;

    (async () => {
      let blob: Blob;
      try {
        const response = await fetch(message.url as string);
        if (!response.ok) {
          sendResponse({
            ok: false,
            hop: "forvo",
            message: `GET ${new URL(message.url as string).hostname} → ${response.status}`,
          });
          return;
        }
        blob = await response.blob();
      } catch (error) {
        sendResponse({
          ok: false,
          hop: "forvo",
          message: (error as Error)?.message ?? "could not fetch the audio",
        });
        return;
      }

      try {
        const { sha256 } = await this.stabburClient.uploadBlob(blob);
        sendResponse({ ok: true, sha256 });
      } catch (error) {
        sendResponse({
          ok: false,
          hop: "stabbur",
          message: error instanceof StabburNotConfiguredError
            ? "stabbur is not configured"
            : (error as Error)?.message ?? "upload failed",
        });
      }
    })();

    return true;
  };
}
