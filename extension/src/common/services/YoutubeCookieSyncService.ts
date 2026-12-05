import { StabburClient } from "./StabburClient.ts";
import { StabburNotConfiguredError } from "../types/stabbur.ts";

export type YoutubeCookieSyncResult =
  | { status: "synced" }
  | { status: "not-logged-in" }
  | { status: "not-configured" }
  | { status: "error"; message: string };

/**
 * youtube-cookie-sync: reads the operator's own YouTube session cookies out
 * of the browser and pushes them to the content service (stabbur), which
 * replaces the cookies file both shadow and stabbur's yt-dlp captures read
 * (ytdlp-client-unification, the tun-repo companion change).
 *
 * The ONE call site that is allowed to read cookies at all — scoped to
 * `.youtube.com` only, never a wildcard, even though the `cookies`
 * permission itself is domain-agnostic once granted.
 */
export class YoutubeCookieSyncService {
  constructor(private readonly stabburClient: StabburClient = new StabburClient()) {}

  private async readYoutubeCookies(): Promise<chrome.cookies.Cookie[]> {
    return chrome.cookies.getAll({ domain: ".youtube.com" });
  }

  /**
   * yt-dlp's `--cookies` flag expects the Netscape cookie-jar format: a
   * `# Netscape HTTP Cookie File` header, then one TAB-separated line per
   * cookie — domain, "include subdomains" flag, path, secure flag, Unix
   * expiry (0 for a session cookie), name, value.
   */
  private formatAsNetscapeCookieJar(cookies: chrome.cookies.Cookie[]): string {
    const lines = cookies.map((cookie) => {
      const domain = cookie.domain.startsWith(".") ? cookie.domain : `.${cookie.domain}`;
      const includeSubdomains = domain.startsWith(".") ? "TRUE" : "FALSE";
      const expiry = cookie.session || cookie.expirationDate == null
        ? "0"
        : String(Math.floor(cookie.expirationDate));
      return [domain, includeSubdomains, cookie.path, cookie.secure ? "TRUE" : "FALSE", expiry, cookie.name, cookie.value].join("\t");
    });
    return `# Netscape HTTP Cookie File\n${lines.join("\n")}\n`;
  }

  public async sync(): Promise<YoutubeCookieSyncResult> {
    const cookies = await this.readYoutubeCookies();
    if (cookies.length === 0) {
      return { status: "not-logged-in" };
    }

    const cookieJar = this.formatAsNetscapeCookieJar(cookies);
    try {
      await this.stabburClient.syncYoutubeCookies(cookieJar);
      return { status: "synced" };
    } catch (error) {
      if (error instanceof StabburNotConfiguredError) {
        return { status: "not-configured" };
      }
      return { status: "error", message: (error as Error)?.message ?? "sync failed" };
    }
  }
}
