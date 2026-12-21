import { Headers as PolyfillHeaders } from "headers-polyfill";
(globalThis as unknown as { Headers: typeof PolyfillHeaders }).Headers = PolyfillHeaders;
import { TranslationCore } from "./core/translationCore.ts";
import { SubtitleCore } from "./core/subtitleCore.ts";
import { TooltipService } from "./services/tooltipService.ts";
import { VideoController } from "./core/videoController.ts";
import { MutationObserverService } from "./services/mutationObserverService.ts";
import { CaptureService } from "./services/captureService.ts";
import { CueTrackerService } from "./services/cueTrackerService.ts";
import { RecordingPillService } from "./services/recordingPillService.ts";
import { ToastService } from "./services/toastService.ts";
import { TranslatorFactory } from "../common/translators/TranslatorFactory.ts";
import { SiteAdapterRegistry } from "../common/adapters/SiteAdapterRegistry.ts";
import { YouTubeSiteAdapter } from "../common/adapters/YouTubeSiteAdapter.ts";
import { CinebySiteAdapter } from "../common/adapters/CinebySiteAdapter.ts";
import { NetflixSiteAdapter } from "../common/adapters/NetflixSiteAdapter.ts";
import { NrkTvSiteAdapter } from "../common/adapters/NrkTvSiteAdapter.ts";
import { JellyfinSiteAdapter } from "../common/adapters/JellyfinSiteAdapter.ts";
import { ForvoSiteAdapter } from "../common/adapters/ForvoSiteAdapter.ts";
import { ForvoAudioSurfaceService } from "./services/forvoAudioSurfaceService.ts";
import { normalizeSettings } from "../common/consts/defaultValues.ts";

SiteAdapterRegistry.register(new YouTubeSiteAdapter());
SiteAdapterRegistry.register(new CinebySiteAdapter());
SiteAdapterRegistry.register(new NetflixSiteAdapter());
SiteAdapterRegistry.register(new NrkTvSiteAdapter());
SiteAdapterRegistry.register(new JellyfinSiteAdapter());
SiteAdapterRegistry.register(new ForvoSiteAdapter());

function injectAdapterStyles(styles: string, id: string): void {
  document.getElementById(id)?.remove();
  const el = document.createElement("style");
  el.id = id;
  el.textContent = styles;
  (document.head ?? document.documentElement).appendChild(el);
}

interface ContentGraph {
  videoController: VideoController;
  cueTrackerService: CueTrackerService | null;
  captureService: CaptureService;
  recordingPillService: RecordingPillService;
  toastService: ToastService;
  subtitles: {
    tooltipService: TooltipService;
    subtitleCore: SubtitleCore;
    mutationObserverService: MutationObserverService;
  } | null;
  // smia-api-realignment SA6: set only on forvo.com — a plain function
  // disposer, same shape every other graph member's dispose() takes.
  disposeForvoAudioLinkCapture: (() => void) | null;
  forvoAudioSurfaceService: ForvoAudioSurfaceService;
}

let activeGraph: ContentGraph | null = null;

function disposeActiveGraph(): void {
  if (!activeGraph) return;
  activeGraph.subtitles?.mutationObserverService.dispose();
  activeGraph.subtitles?.tooltipService.dispose();
  activeGraph.subtitles?.subtitleCore.dispose();
  activeGraph.cueTrackerService?.dispose();
  activeGraph.captureService.dispose();
  activeGraph.recordingPillService.dispose();
  activeGraph.toastService.dispose();
  activeGraph.videoController.dispose();
  activeGraph.disposeForvoAudioLinkCapture?.();
  activeGraph.forvoAudioSurfaceService.dispose();
  activeGraph = null;
}

const main = async () => {
  try {
    disposeActiveGraph();

    // Capture (task 11) works on any page the content script runs on, not
    // only the sites with a matching ISiteAdapter — `adapter` may be null
    // here, and CaptureService degrades to generic {web, title} provenance.
    const adapter = SiteAdapterRegistry.getActiveAdapter();

    if (adapter?.styles) {
      injectAdapterStyles(adapter.styles, "ht-adapter-styles");
    }

    const videoController = new VideoController(adapter ?? undefined);
    // segment-recording: only meaningful where an adapter knows what a
    // "cue" even is — null on a page with no matching adapter, and
    // CaptureService/the surface then offer no segment recording at all.
    const cueTrackerService = adapter ? new CueTrackerService(adapter, videoController) : null;
    cueTrackerService?.start();
    const captureService = new CaptureService(adapter, videoController, cueTrackerService);
    const recordingPillService = new RecordingPillService();
    const toastService = new ToastService();
    const forvoAudioSurfaceService = new ForvoAudioSurfaceService();

    let subtitles: ContentGraph["subtitles"] = null;
    if (adapter) {
      const stored = await chrome.storage.sync.get("settings");
      const settings = normalizeSettings(stored?.settings);

      // TranslationCore's own constructor param is MT-only (it only ever
      // backs save-to-dictionary's "primary cell" — unrelated to the
      // dictionary LOOKUP kind — see updateCurrentTranslationData).
      const providers: string[] = settings.machineTranslation.providers.length
        ? settings.machineTranslation.providers
        : ["google"];
      const googleFallback = TranslatorFactory.create("google");

      const translationCore = new TranslationCore(providers, googleFallback);
      // D5: the tooltip's click path opens CaptureService's surface. A
      // graph-level reference, not a message — captureService is already
      // constructed above in this same graph.
      const tooltipService = new TooltipService(translationCore, adapter, captureService);
      const subtitleCore = new SubtitleCore(tooltipService, adapter);
      const mutationObserverService = new MutationObserverService(subtitleCore, videoController, tooltipService, adapter);

      subtitles = { tooltipService, subtitleCore, mutationObserverService };
    }

    const disposeForvoAudioLinkCapture = adapter instanceof ForvoSiteAdapter
      ? adapter.attachAudioLinkCapture((resolution) => forvoAudioSurfaceService.open(resolution))
      : null;

    activeGraph = {
      videoController, cueTrackerService, captureService, recordingPillService, toastService, subtitles,
      disposeForvoAudioLinkCapture, forvoAudioSurfaceService,
    };
  } catch (error) {
    console.error(error);
  }
};

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "sync" && changes.settings?.newValue) {
    main(); // Reinitialize the settings service when the settings change
  }
});

main();