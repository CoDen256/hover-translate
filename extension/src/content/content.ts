import { Headers as PolyfillHeaders } from "headers-polyfill";
(globalThis as unknown as { Headers: typeof PolyfillHeaders }).Headers = PolyfillHeaders;
import { TranslationCore } from "./core/translationCore.ts";
import { SubtitleCore } from "./core/subtitleCore.ts";
import { TooltipService } from "./services/tooltipService.ts";
import { VideoController } from "./core/videoController.ts";
import { MutationObserverService } from "./services/mutationObserverService.ts";
import { TranslatorFactory } from "../common/translators/TranslatorFactory.ts";
import { SiteAdapterRegistry } from "../common/adapters/SiteAdapterRegistry.ts";
import { YouTubeSiteAdapter } from "../common/adapters/YouTubeSiteAdapter.ts";
import { CinebySiteAdapter } from "../common/adapters/CinebySiteAdapter.ts";
import { NetflixSiteAdapter } from "../common/adapters/NetflixSiteAdapter.ts";

SiteAdapterRegistry.register(new YouTubeSiteAdapter());
SiteAdapterRegistry.register(new CinebySiteAdapter());
SiteAdapterRegistry.register(new NetflixSiteAdapter());

function injectAdapterStyles(styles: string, id: string): void {
  document.getElementById(id)?.remove();
  const el = document.createElement("style");
  el.id = id;
  el.textContent = styles;
  (document.head ?? document.documentElement).appendChild(el);
}

interface ContentGraph {
  tooltipService: TooltipService;
  subtitleCore: SubtitleCore;
  videoController: VideoController;
  mutationObserverService: MutationObserverService;
}

let activeGraph: ContentGraph | null = null;

function disposeActiveGraph(): void {
  if (!activeGraph) return;
  activeGraph.mutationObserverService.dispose();
  activeGraph.tooltipService.dispose();
  activeGraph.subtitleCore.dispose();
  activeGraph.videoController.dispose();
  activeGraph = null;
}

const main = async () => {
  try {
    disposeActiveGraph();

    const adapter = SiteAdapterRegistry.getActiveAdapter();
    if (!adapter) return;

    if (adapter.styles) {
      injectAdapterStyles(adapter.styles, "ht-adapter-styles");
    }

    const settings = await chrome.storage.sync.get("settings");

    const providers: string[] = settings?.settings?.providers?.length ? settings.settings.providers : ["google"];
    const googleFallback = TranslatorFactory.create("google");

    const translationCore = new TranslationCore(providers, googleFallback);
    const tooltipService = new TooltipService(translationCore, adapter);
    const subtitleCore = new SubtitleCore(tooltipService, adapter);
    const videoController = new VideoController();
    const mutationObserverService = new MutationObserverService(subtitleCore, videoController, tooltipService, adapter);

    activeGraph = { tooltipService, subtitleCore, videoController, mutationObserverService };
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