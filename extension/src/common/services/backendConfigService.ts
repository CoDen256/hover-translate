import { StorageService } from "./storageService.ts";
import { BackendConfig } from "../types/backendConfig.ts";

const BACKEND_CONFIG_KEY = "backendConfig";

export class BackendConfigService {
  constructor(
    private readonly storageService: StorageService = new StorageService(),
  ) {}

  public async get(): Promise<BackendConfig | null> {
    return this.storageService.get<BackendConfig>(BACKEND_CONFIG_KEY, "local");
  }

  public async set(config: BackendConfig): Promise<void> {
    return this.storageService.set(BACKEND_CONFIG_KEY, config, "local");
  }

  public isConfigured(config: BackendConfig | null): config is BackendConfig {
    return !!config?.host && !!config.smiaToken;
  }

  public isStabburConfigured(config: BackendConfig | null): config is BackendConfig {
    return !!config?.host && !!config.stabburToken;
  }

  public smiaBaseUrl(config: BackendConfig): string {
    return `${config.host.replace(/\/+$/, "")}/smia`;
  }

  public stabburBaseUrl(config: BackendConfig): string {
    return `${config.host.replace(/\/+$/, "")}/stabbur`;
  }
}
