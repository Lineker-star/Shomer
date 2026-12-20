import { createHmac } from "node:crypto";

export interface DrmSystems {
  widevine?: { licenseUrl: string };
  playready?: { licenseUrl: string };
  fairplay?: { licenseUrl: string; certificateUrl: string };
}
export interface DrmConfig {
  /** True when nothing is really protected (mock provider): the UI must say TEST MODE. */
  testMode: boolean;
  systems: DrmSystems;
  /** Short-lived JWT the licence server verifies (sent as `Authorization: Bearer`). */
  token: string;
}
export interface DrmProvider {
  readonly id: "mock" | "generic";
  readonly testMode: boolean;
  configFor(ctx: { sessionId: string; assetId: string; expiresAt: number }): DrmConfig;
}

const b64u = (b: Buffer | string) => Buffer.from(b).toString("base64url");

/** HS256 JWT. Licence servers (BuyDRM, EZDRM, Bunny MediaCage, ...) are configured with the same shared secret. */
export function signDrmToken(claims: Record<string, string | number>, secret: string): string {
  const head = b64u(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const body = b64u(JSON.stringify(claims));
  const sig = createHmac("sha256", secret).update(`${head}.${body}`).digest("base64url");
  return `${head}.${body}.${sig}`;
}

/** Nothing is protected; used outside production so the flow can be exercised. Always labelled TEST MODE. */
export class MockDrmProvider implements DrmProvider {
  readonly id = "mock" as const;
  readonly testMode = true;
  configFor(): DrmConfig {
    return { testMode: true, systems: {}, token: "" };
  }
}

/**
 * Vendor-neutral DRM: Widevine / PlayReady / FairPlay licence server URLs from configuration plus a signed token.
 * Written from the generic CENC/CBCS player contract, NOT yet run against a real licence server or DRM-packaged content.
 */
export class GenericDrmProvider implements DrmProvider {
  readonly id = "generic" as const;
  readonly testMode = false;
  constructor(
    private readonly cfg: {
      secret: string;
      widevineUrl?: string;
      playreadyUrl?: string;
      fairplayUrl?: string;
      fairplayCertUrl?: string;
    },
  ) {}
  configFor(ctx: { sessionId: string; assetId: string; expiresAt: number }): DrmConfig {
    const systems: DrmSystems = {};
    if (this.cfg.widevineUrl) systems.widevine = { licenseUrl: this.cfg.widevineUrl };
    if (this.cfg.playreadyUrl) systems.playready = { licenseUrl: this.cfg.playreadyUrl };
    if (this.cfg.fairplayUrl && this.cfg.fairplayCertUrl)
      systems.fairplay = {
        licenseUrl: this.cfg.fairplayUrl,
        certificateUrl: this.cfg.fairplayCertUrl,
      };
    return {
      testMode: false,
      systems,
      token: signDrmToken(
        { sub: ctx.sessionId, aid: ctx.assetId, exp: ctx.expiresAt },
        this.cfg.secret,
      ),
    };
  }
}

export function createDrmProvider(cfg: {
  appEnv: string;
  secret?: string;
  widevineUrl?: string;
  playreadyUrl?: string;
  fairplayUrl?: string;
  fairplayCertUrl?: string;
}): DrmProvider | null {
  const any = cfg.widevineUrl || cfg.playreadyUrl || (cfg.fairplayUrl && cfg.fairplayCertUrl);
  if (cfg.secret && any) return new GenericDrmProvider({ ...cfg, secret: cfg.secret });
  return cfg.appEnv === "production" ? null : new MockDrmProvider();
}
