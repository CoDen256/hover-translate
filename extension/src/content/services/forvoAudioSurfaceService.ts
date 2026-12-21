import noteSurfaceCss from "../../common/ui/noteSurface/noteSurface.css?raw";
import { FORVO_AUDIO_SURFACE_HOST_ATTR } from "../consts/consts.ts";
import { ForvoAudioResolution } from "../../common/adapters/ForvoSiteAdapter.ts";
import { StabburClient } from "../../common/services/StabburClient.ts";
import { StabburNotConfiguredError } from "../../common/types/stabbur.ts";

const COPY_CONFIRMATION_MS = 2200;

// design C4: a fixed 332px/13px surface, independent of the operator's
// configured note-surface size — settled, not derived from state.tooltipTheme
// the way inlineCaptureSurfaceService's popup is.
const FORVO_NS_FS = "13px";
const FORVO_NS_SCALE = "1";
const FORVO_NS_W = "332px";

export class ForvoAudioSurfaceService {
  private host: HTMLDivElement | null = null;
  private sendAbortController: AbortController | null = null;
  private stabburClient = new StabburClient();
  private escapeKeydownHandler: ((event: KeyboardEvent) => void) | null = null;
  private outsideClickHandler: ((event: MouseEvent) => void) | null = null;
  private scrollHandler: (() => void) | null = null;

  public open(resolution: ForvoAudioResolution): void {
    this.dismiss();

    const host = document.createElement("div");
    host.setAttribute(FORVO_AUDIO_SURFACE_HOST_ATTR, "");
    host.style.all = "initial";
    host.style.position = "absolute";
    host.style.zIndex = "2147483647";
    const container = document.fullscreenElement ?? document.body;
    container.appendChild(host);

    const shadow = host.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = noteSurfaceCss;
    shadow.appendChild(style);
    this.host = host;

    const root = document.createElement("div");
    root.className = "ns";
    root.style.setProperty("--ns-fs", FORVO_NS_FS);
    root.style.setProperty("--ns-scale", FORVO_NS_SCALE);
    root.style.setProperty("--ns-w", FORVO_NS_W);

    const popover = document.createElement("div");
    popover.className = "ns-popover";
    root.appendChild(popover);

    const notch = document.createElement("div");
    notch.className = "ns-notch";
    popover.appendChild(notch);

    const bar = document.createElement("div");
    bar.className = "ns-bar";
    bar.innerHTML = `
      <svg class="ns-bar__mark" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 .8 15.2 8 8 15.2.8 8 8 .8Z" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M8 4.6 11.4 8 8 11.4 4.6 8 8 4.6Z" fill="currentColor"/></svg>
      <span class="ns-bar__name">Forvo&nbsp;audio</span><span class="ns-bar__rule"></span>
    `;
    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "ns-bar__x";
    closeBtn.textContent = "esc";
    closeBtn.title = "Dismiss (Esc)";
    closeBtn.setAttribute("aria-label", "Dismiss");
    closeBtn.addEventListener("click", () => this.dismiss());
    bar.appendChild(closeBtn);
    popover.appendChild(bar);

    const body = document.createElement("div");
    body.className = "ns-body";
    popover.appendChild(body);

    // who — the word alone, deliberately no contributor name (design C4)
    const who = document.createElement("div");
    who.className = "ns-who";
    const wordEl = document.createElement("b");
    wordEl.textContent = resolution.word;
    who.appendChild(wordEl);
    body.appendChild(who);

    const addressField = document.createElement("div");
    body.appendChild(addressField);

    const actions = document.createElement("div");
    actions.className = "ns-actions";
    body.appendChild(actions);

    const outcomeHost = document.createElement("div");
    body.appendChild(outcomeHost);

    const status = document.createElement("div");
    status.className = "ns-status";
    body.appendChild(status);

    const setStatus = (text: string, kind: "" | "ok" | "crit" = "") => {
      status.className = `ns-status${kind ? ` ns-status--${kind}` : ""}`;
      status.innerHTML = text ? `<span class="dot"></span>${text}` : "";
    };

    shadow.appendChild(root);

    if (!resolution.audioUrl) {
      // R-27: unresolved — opens, says so, offers neither Copy nor Send.
      addressField.innerHTML = "<div class=\"ns-label\">Audio address</div>";
      const empty = document.createElement("div");
      empty.className = "ns-empty";
      empty.innerHTML = `
        <svg width="13" height="13" viewBox="0 0 14 14" aria-hidden="true"><circle cx="7" cy="7" r="6" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M4.4 7h5.2" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>
        <span>No address. Clicking a pronunciation did not produce a request this surface could observe — try it again.</span>
      `;
      addressField.appendChild(empty);
      setStatus("Nothing to copy or send.");
      this.finishOpen(host, popover, resolution.anchorRect);
      return;
    }

    const audioUrl = resolution.audioUrl;

    addressField.innerHTML = "<div class=\"ns-label\">Audio address <i>mp3</i><button type=\"button\">show all</button></div>";
    const showAllBtn = addressField.querySelector("button") as HTMLButtonElement;
    const urlEl = document.createElement("div");
    urlEl.className = "ns-url";
    urlEl.textContent = audioUrl;
    addressField.appendChild(urlEl);
    showAllBtn.addEventListener("click", () => {
      const isOpen = urlEl.classList.toggle("is-open");
      showAllBtn.textContent = isOpen ? "clamp" : "show all";
    });

    const copyBtn = document.createElement("button");
    copyBtn.type = "button";
    copyBtn.className = "ns-btn ns-btn--copy";
    copyBtn.textContent = "Copy";
    let copyResetTimer: ReturnType<typeof setTimeout> | null = null;
    copyBtn.addEventListener("click", () => {
      // The fix: this write happens from a real button press, which Chrome
      // accepts — the old `play`-handler write had no user activation.
      navigator.clipboard.writeText(audioUrl).then(
        () => {
          copyBtn.classList.add("is-done");
          copyBtn.textContent = "Copied ✓";
          setStatus("Address on the clipboard.", "ok");
          if (copyResetTimer) clearTimeout(copyResetTimer);
          copyResetTimer = setTimeout(() => {
            copyBtn.classList.remove("is-done");
            copyBtn.textContent = "Copy";
          }, COPY_CONFIRMATION_MS);
        },
        () => setStatus("Could not copy the address.", "crit"),
      );
    });
    actions.appendChild(copyBtn);

    const sendBtn = document.createElement("button");
    sendBtn.type = "button";
    sendBtn.className = "ns-btn ns-btn--primary";
    sendBtn.textContent = "Send to stabbur";
    actions.appendChild(sendBtn);

    const renderSendIdle = (label: string) => {
      sendBtn.disabled = false;
      sendBtn.classList.remove("ns-btn--busy");
      sendBtn.innerHTML = label;
    };

    const runSend = () => {
      this.sendAbortController?.abort();
      const abortController = new AbortController();
      this.sendAbortController = abortController;
      sendBtn.disabled = true;
      sendBtn.classList.add("ns-btn--busy");
      sendBtn.innerHTML = "<span class=\"ns-spin\"></span>Sending…";
      outcomeHost.replaceChildren();
      setStatus("Fetching the mp3 from Forvo…");

      fetch(audioUrl, { signal: abortController.signal })
        .then((response) => {
          if (abortController.signal.aborted) return null;
          if (!response.ok) {
            throw new ForvoFetchError(`GET ${new URL(audioUrl).hostname} → ${response.status}`);
          }
          return response.blob();
        })
        .then((blob) => {
          if (abortController.signal.aborted || !blob) return;
          setStatus("Uploading to stabbur…");
          return this.stabburClient.uploadBlob(blob).then(({ sha256 }) => {
            if (abortController.signal.aborted) return;
            renderSendIdle("Send again");
            const outcome = document.createElement("div");
            outcome.className = "ns-out ns-out--ok";
            outcome.innerHTML = `
              <div class="ns-out__head">
                <svg width="13" height="13" viewBox="0 0 14 14" aria-hidden="true"><path d="M2 7.4 5.4 11 12 3.4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
                Stored in stabbur
              </div>
              <div class="ns-sha"><span class="k">sha256</span><code></code><button type="button">copy hash</button></div>
              <p>An unattached blob. It belongs to no note — attach it from stabbur's note editor with this hash.</p>
            `;
            // textContent, not templated into the innerHTML above — sha256
            // comes from stabbur's response and isn't shape-validated
            // (StabburClient.uploadBlob casts, doesn't check), same reason
            // the failure path below sets .textContent for `reason`.
            (outcome.querySelector("code") as HTMLElement).textContent = sha256;
            outcomeHost.replaceChildren(outcome);
            const copyHashBtn = outcome.querySelector("button") as HTMLButtonElement;
            copyHashBtn.addEventListener("click", () => {
              navigator.clipboard.writeText(sha256).then(() => setStatus("Hash copied.", "ok"));
            });
            setStatus("Sent. The address is still copyable.", "ok");
          });
        })
        .catch((error) => {
          if (abortController.signal.aborted) return;
          renderSendIdle("Retry");
          const reason = error instanceof ForvoFetchError
            ? error.message
            : error instanceof StabburNotConfiguredError
              ? "stabbur is not configured"
              : (error as Error)?.message ?? "request failed";
          const head = error instanceof ForvoFetchError ? "Forvo would not serve the file" : "stabbur did not take it";
          const outcome = document.createElement("div");
          outcome.className = "ns-out ns-out--crit";
          outcome.innerHTML = `
            <div class="ns-out__head">
              <svg width="13" height="13" viewBox="0 0 14 14" aria-hidden="true"><circle cx="7" cy="7" r="6" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M7 4v3.6M7 9.8v.1" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
              ${head}
            </div>
            <div class="ns-reason"></div>
            <p>Nothing was stored and nothing was queued. The address above is unaffected.</p>
          `;
          (outcome.querySelector(".ns-reason") as HTMLElement).textContent = reason;
          outcomeHost.replaceChildren(outcome);
          setStatus("Send failed.", "crit");
        });
    };

    sendBtn.addEventListener("click", runSend);
    runSend();

    this.finishOpen(host, popover, resolution.anchorRect);
  }

  private finishOpen(
    host: HTMLDivElement,
    popover: HTMLDivElement,
    anchorRect: ForvoAudioResolution["anchorRect"],
  ): void {
    this.position(host, popover, anchorRect);

    const dismissOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (this.host !== host) return;
      event.preventDefault();
      this.dismiss();
    };
    this.escapeKeydownHandler = dismissOnEscape;
    document.addEventListener("keydown", dismissOnEscape, true);

    // R-25/outside click: clicking outside the surface dismisses it, except
    // a click that's about to open a NEW surface (another pronunciation) —
    // that path calls open() directly, which already calls dismiss() first.
    const onOutsideClick = (event: MouseEvent) => {
      if (this.host !== host) return;
      const path = event.composedPath();
      if (path.includes(host)) return;
      this.dismiss();
    };
    this.outsideClickHandler = onOutsideClick;
    document.addEventListener("click", onOutsideClick, true);

    const onScroll = () => {
      if (this.host !== host) return;
      this.dismiss();
    };
    this.scrollHandler = onScroll;
    window.addEventListener("scroll", onScroll, true);
  }

  private position(
    host: HTMLDivElement,
    popover: HTMLDivElement,
    anchorRect: ForvoAudioResolution["anchorRect"],
  ): void {
    const GAP = 10;
    const MARGIN = 12;
    const width = 332;

    const anchor = anchorRect ?? { left: 0, right: 0, top: 0, bottom: 0 };
    let left = anchor.right + window.scrollX + GAP;
    let top = anchor.top + window.scrollY;

    if (left + width > window.scrollX + window.innerWidth - MARGIN) {
      left = anchor.left + window.scrollX - width - GAP;
      popover.classList.add("ns--notch-right");
    }
    if (left < window.scrollX + MARGIN) {
      left = window.scrollX + MARGIN;
    }
    top = Math.max(window.scrollY + MARGIN, top);

    host.style.left = `${left}px`;
    host.style.top = `${top}px`;
  }

  public dismiss(): void {
    this.sendAbortController?.abort();
    this.sendAbortController = null;
    if (this.escapeKeydownHandler) {
      document.removeEventListener("keydown", this.escapeKeydownHandler, true);
      this.escapeKeydownHandler = null;
    }
    if (this.outsideClickHandler) {
      document.removeEventListener("click", this.outsideClickHandler, true);
      this.outsideClickHandler = null;
    }
    if (this.scrollHandler) {
      window.removeEventListener("scroll", this.scrollHandler, true);
      this.scrollHandler = null;
    }
    this.host?.remove();
    this.host = null;
  }

  public dispose(): void {
    this.dismiss();
  }
}

class ForvoFetchError extends Error {}
