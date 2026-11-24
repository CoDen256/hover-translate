import recordingPillCss from "./recordingPill.css?raw";

const VISIBLE_KEY = "ht-pill-visible";
const HAS_RECORDED_KEY = "ht-pill-has-recorded";
const POLL_MS = 1000;

interface Status {
  recording: boolean;
  tabTitle?: string;
  elapsedMs?: number;
  isCallerTab?: boolean;
}

function sendMessage<T>(message: Record<string, unknown>): Promise<T> {
  return chrome.runtime.sendMessage(message) as Promise<T>;
}

function formatClock(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

// The recording pill (design D6, D11). Alt+Shift+R and the context menu
// only toggle its visibility (tabAudioRecorderService + recordingPill-
// CommandService own start/stop); the pill itself is the primary control
// once shown. See pillVisibilityRegistryService.ts for the cross-tab
// bookkeeping behind "hiding the last visible pill stops and saves" (A15).
export class RecordingPillService {
  private host: HTMLDivElement | null = null;
  private pollHandle: ReturnType<typeof setInterval> | null = null;
  private collapsed = false;
  private hasRecorded = sessionStorage.getItem(HAS_RECORDED_KEY) === "1";
  private fullscreenHandler = () => this.reparent();
  private pagehideHandler = () => this.dispose();
  private pendingAction = false;

  constructor() {
    chrome.runtime.onMessage.addListener(this.handleMessage);
    document.addEventListener("fullscreenchange", this.fullscreenHandler);
    // Real (cross-origin) navigation destroys this content-script instance
    // without running content.ts's disposeActiveGraph() first — pagehide is
    // the one reliable hook to still report the pill gone (see dispose()).
    window.addEventListener("pagehide", this.pagehideHandler);

    if (sessionStorage.getItem(VISIBLE_KEY) === "1") {
      this.show();
    }
  }

  public dispose(): void {
    chrome.runtime.onMessage.removeListener(this.handleMessage);
    document.removeEventListener("fullscreenchange", this.fullscreenHandler);
    window.removeEventListener("pagehide", this.pagehideHandler);
    // A tab whose pill was visible must not leave a stale "visible" entry
    // in the background's registry when its content-script instance goes
    // away (a settings-driven reinit here, or real navigation via
    // pagehideHandler below) — a stale entry would make another tab's
    // isAnyOtherTabPillVisible() wrongly return true and skip the A15
    // stop+save safety net.
    if (this.host) {
      sendMessage({ action: "reportPillVisibility", visible: false }).catch(() => undefined);
    }
    this.stopPolling();
    this.host?.remove();
    this.host = null;
  }

  private handleMessage = (message: { action?: string }): void => {
    if (message?.action === "toggleRecordingPill") {
      this.toggleVisibility();
    }
  };

  private async toggleVisibility(): Promise<void> {
    if (this.host) {
      await this.hide();
    } else {
      this.show();
    }
  }

  private show(): void {
    if (this.host) return;
    sessionStorage.setItem(VISIBLE_KEY, "1");
    sendMessage({ action: "reportPillVisibility", visible: true }).catch(() => undefined);

    const host = document.createElement("div");
    host.style.all = "initial";
    const shadow = host.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = recordingPillCss;
    shadow.appendChild(style);

    const root = document.createElement("div");
    root.className = `rp${this.hasRecorded ? " has-recorded" : ""}`;
    shadow.appendChild(root);

    const pill = document.createElement("div");
    pill.className = "rp-pill";
    root.appendChild(pill);

    const grip = document.createElement("button");
    grip.type = "button";
    grip.className = "rp-grip";
    grip.title = "Collapse";
    grip.textContent = "⋮⋮";
    grip.addEventListener("click", () => {
      this.collapsed = !this.collapsed;
      root.classList.toggle("is-collapsed", this.collapsed);
    });
    pill.appendChild(grip);

    const dot = document.createElement("span");
    dot.className = "rp-dot";
    pill.appendChild(dot);

    const clock = document.createElement("span");
    clock.className = "rp-clock";
    clock.textContent = "0:00";
    pill.appendChild(clock);

    const label = document.createElement("span");
    label.className = "rp-label";
    pill.appendChild(label);

    const toggleBtn = document.createElement("button");
    toggleBtn.type = "button";
    toggleBtn.className = "rp-toggle";
    toggleBtn.textContent = "Start";
    pill.appendChild(toggleBtn);

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "rp-close";
    closeBtn.textContent = "×";
    closeBtn.title = "Close (stops and saves if recording)";
    pill.appendChild(closeBtn);

    const refusal = document.createElement("div");
    refusal.className = "rp-refusal";
    refusal.style.display = "none";
    root.appendChild(refusal);

    toggleBtn.addEventListener("click", () => this.handleToggleClick(root, refusal));
    closeBtn.addEventListener("click", () => this.handleClose());

    this.host = host;
    this.reparent();
    this.refreshStatus(root, clock, label, toggleBtn);
    this.startPolling(root, clock, label, toggleBtn);
  }

  private async hide(): Promise<void> {
    if (!this.host) return;

    // A15: hiding the LAST visible pill while its own tab is recording
    // would leave a recording running with nothing on screen anywhere —
    // stop and save instead of just hiding in that one case.
    const status = await sendMessage<Status>({ action: "getTabRecordingStatus" }).catch(() => null);
    if (status?.recording && status.isCallerTab) {
      // An unreachable background (e.g. service-worker restart in flight)
      // must fail conservatively toward "no other tab visible" — toward
      // stopping and saving — never toward silently skipping the safety
      // net (A15).
      const { anyOther } = await sendMessage<{ anyOther: boolean }>({ action: "isAnyOtherTabPillVisible" }).catch(() => ({ anyOther: false }));
      if (!anyOther) {
        await sendMessage({ action: "requestPillStop" }).catch(() => undefined);
        this.hasRecorded = true;
        sessionStorage.setItem(HAS_RECORDED_KEY, "1");
      }
    }

    sessionStorage.removeItem(VISIBLE_KEY);
    sendMessage({ action: "reportPillVisibility", visible: false }).catch(() => undefined);
    this.stopPolling();
    this.host.remove();
    this.host = null;
  }

  private async handleClose(): Promise<void> {
    // D11: close stops and saves from ANY tab, recording or not — one
    // rule, no exception for an observer tab.
    const status = await sendMessage<Status>({ action: "getTabRecordingStatus" }).catch(() => null);
    if (status?.recording) {
      await sendMessage({ action: "requestPillStop" }).catch(() => undefined);
      this.hasRecorded = true;
      sessionStorage.setItem(HAS_RECORDED_KEY, "1");
    }
    sessionStorage.removeItem(VISIBLE_KEY);
    sendMessage({ action: "reportPillVisibility", visible: false }).catch(() => undefined);
    this.stopPolling();
    this.host?.remove();
    this.host = null;
  }

  private async handleToggleClick(
    root: HTMLDivElement,
    refusal: HTMLDivElement,
  ): Promise<void> {
    if (this.pendingAction) return;
    this.pendingAction = true;
    refusal.style.display = "none";

    const isRecording = root.classList.contains("is-recording");
    if (isRecording) {
      await sendMessage({ action: "requestPillStop" }).catch(() => undefined);
      this.hasRecorded = true;
      sessionStorage.setItem(HAS_RECORDED_KEY, "1");
    } else {
      const result = await sendMessage<{ success: boolean; blockedByTabTitle?: string }>(
        { action: "requestPillStart" },
      ).catch(() => ({ success: false, blockedByTabTitle: undefined }));
      if (!result.success && result.blockedByTabTitle) {
        refusal.textContent = `Already recording in "${result.blockedByTabTitle}"`;
        refusal.style.display = "block";
        setTimeout(() => { refusal.style.display = "none"; }, 2500);
      }
    }

    this.pendingAction = false;
  }

  private reparent(): void {
    if (!this.host) return;
    const container = document.fullscreenElement ?? document.body;
    if (this.host.parentElement !== container) {
      container.appendChild(this.host);
    }
  }

  private startPolling(
    root: HTMLDivElement,
    clock: HTMLSpanElement,
    label: HTMLSpanElement,
    toggleBtn: HTMLButtonElement,
  ): void {
    this.stopPolling();
    this.pollHandle = setInterval(() => this.refreshStatus(root, clock, label, toggleBtn), POLL_MS);
  }

  private stopPolling(): void {
    if (this.pollHandle) clearInterval(this.pollHandle);
    this.pollHandle = null;
  }

  private async refreshStatus(
    root: HTMLDivElement,
    clock: HTMLSpanElement,
    label: HTMLSpanElement,
    toggleBtn: HTMLButtonElement,
  ): Promise<void> {
    const status = await sendMessage<Status>({ action: "getTabRecordingStatus" }).catch(() => null);
    if (!this.host) return; // dismissed while awaiting

    if (status?.recording) {
      root.classList.add("is-recording");
      clock.textContent = formatClock(status.elapsedMs ?? 0);
      label.textContent = status.isCallerTab ? "" : status.tabTitle ?? "another tab";
      toggleBtn.textContent = "Stop";
    } else {
      root.classList.remove("is-recording");
      clock.textContent = "0:00";
      label.textContent = "";
      toggleBtn.textContent = "Start";
    }
  }
}
