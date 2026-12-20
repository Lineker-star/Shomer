/**
 * VideoProvider: where a ready video asset is streamed from. The web app never talks to R2/Bunny/Mux directly;
 * it asks the provider for a manifest URL that embeds a signed playback token.
 */
export interface VideoAssetRef {
  id: string;
  provider: string;
  r2Prefix: string | null;
  /** "audio_only" selects the audio-only rendition's manifest. */
  kind?: string;
}

export interface PlaybackUrls {
  manifestUrl: string;
  /** Base for sibling files such as subtitles (same token path). */
  baseUrl: string;
}

export interface VideoProvider {
  readonly id: "mock" | "r2hls";
  /** Mock providers must be labelled TEST MODE in the UI. */
  readonly testMode: boolean;
  urlsFor(asset: VideoAssetRef, token: string): PlaybackUrls;
}

/** Serves the bundled test clip through the app's own token-checked route. Not real content. */
export class MockVideoProvider implements VideoProvider {
  readonly id = "mock" as const;
  readonly testMode = true;
  urlsFor(asset: VideoAssetRef, token: string): PlaybackUrls {
    const baseUrl = `/api/playback/media/${token}`;
    return {
      manifestUrl:
        asset.kind === "audio_only" ? `${baseUrl}/audio/master.m3u8` : `${baseUrl}/master.m3u8`,
      baseUrl,
    };
  }
}

/** HLS in Cloudflare R2, served by the media worker, which verifies the same signed token. */
export class R2HlsProvider implements VideoProvider {
  readonly id = "r2hls" as const;
  readonly testMode = false;
  constructor(private readonly workerUrl: string) {}
  urlsFor(_asset: VideoAssetRef, token: string): PlaybackUrls {
    const baseUrl = `${this.workerUrl.replace(/\/$/, "")}/v/${token}`;
    return { manifestUrl: `${baseUrl}/master.m3u8`, baseUrl };
  }
}

export function createVideoProvider(cfg: {
  provider: string;
  workerUrl?: string | undefined;
}): VideoProvider {
  if (cfg.provider === "r2hls") {
    if (!cfg.workerUrl) throw new Error("VIDEO_PROVIDER=r2hls needs MEDIA_WORKER_URL");
    return new R2HlsProvider(cfg.workerUrl);
  }
  return new MockVideoProvider();
}
