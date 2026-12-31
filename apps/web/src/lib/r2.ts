import "server-only";
import {
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

/** Cloudflare R2 over its S3 API. Returns null when R2 is not configured (callers fall back or refuse). */
export function r2() {
  const account = process.env.R2_ACCOUNT_ID?.trim();
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim();
  const masters = process.env.R2_BUCKET_MASTERS?.trim();
  if (!account || !accessKeyId || !secretAccessKey || !masters) return null;
  const client = new S3Client({
    region: "auto",
    endpoint: `https://${account}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId, secretAccessKey },
  });
  const media = process.env.R2_BUCKET_MEDIA?.trim();
  const removeAll = async (bucket: string, prefix: string) => {
    for (;;) {
      const l = await client.send(new ListObjectsV2Command({ Bucket: bucket, Prefix: prefix }));
      const keys = (l.Contents ?? []).map((o) => ({ Key: o.Key! }));
      if (keys.length)
        await client.send(new DeleteObjectsCommand({ Bucket: bucket, Delete: { Objects: keys } }));
      if (!l.IsTruncated) return;
    }
  };
  return {
    masters,
    /** Removes one asset's original upload and its converted files (exact key / asset prefix only). */
    deleteAsset: async (masterKey: string | null, assetId: string) => {
      if (masterKey)
        await client.send(
          new DeleteObjectsCommand({ Bucket: masters, Delete: { Objects: [{ Key: masterKey }] } }),
        );
      if (media) await removeAll(media, `assets/${assetId}/`);
    },
    /** Signed, time-limited link that plays an uploaded original in the browser (range requests supported). */
    presignGet: (key: string, ttlS: number, downloadName?: string, contentType?: string) =>
      getSignedUrl(
        client,
        new GetObjectCommand({
          Bucket: masters,
          Key: key,
          ...(contentType ? { ResponseContentType: contentType } : {}),
          ...(downloadName
            ? {
                ResponseContentDisposition: `attachment; filename="${downloadName.replace(/[^\x20-\x7e]|["\\]/g, "_")}"; filename*=UTF-8''${encodeURIComponent(downloadName)}`,
              }
            : {}),
        }),
        { expiresIn: ttlS },
      ),
    /** One short-lived PUT URL (R2 allows up to 5 GiB in a single PUT). */
    presignPut: (key: string, contentType: string) =>
      getSignedUrl(
        client,
        new PutObjectCommand({ Bucket: masters, Key: key, ContentType: contentType }),
        {
          expiresIn: 3600,
        },
      ),
    /** Small text files (captions) kept next to the originals in the private bucket. */
    putText: async (key: string, body: string, contentType: string) => {
      await client.send(
        new PutObjectCommand({ Bucket: masters, Key: key, Body: body, ContentType: contentType }),
      );
    },
    getText: async (key: string): Promise<string | null> => {
      try {
        const o = await client.send(new GetObjectCommand({ Bucket: masters, Key: key }));
        return (await o.Body?.transformToString("utf-8")) ?? null;
      } catch {
        return null;
      }
    },
    /** Deletes exactly one object. */
    deleteKey: async (key: string) => {
      await client.send(
        new DeleteObjectsCommand({ Bucket: masters, Delete: { Objects: [{ Key: key }] } }),
      );
    },
    /** Size of an uploaded master, or null when it does not exist. */
    masterSize: async (key: string) => {
      try {
        const h = await client.send(new HeadObjectCommand({ Bucket: masters, Key: key }));
        return Number(h.ContentLength ?? 0);
      } catch {
        return null;
      }
    },
  };
}
