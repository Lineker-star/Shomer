import "server-only";
import {
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  CreateMultipartUploadCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListMultipartUploadsCommand,
  ListObjectsV2Command,
  ListPartsCommand,
  PutObjectCommand,
  S3Client,
  UploadPartCommand,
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
    // Signed part URLs are used by the browser, which cannot add the SDK's optional checksums.
    requestChecksumCalculation: "WHEN_REQUIRED",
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
  /** The open multipart upload for exactly this key, if there is one. */
  const openUpload = async (key: string): Promise<string | null> => {
    const l = await client.send(new ListMultipartUploadsCommand({ Bucket: masters, Prefix: key }));
    return (l.Uploads ?? []).find((u) => u.Key === key)?.UploadId ?? null;
  };
  const listParts = async (key: string, uploadId: string) => {
    const parts: { n: number; size: number; etag: string }[] = [];
    let marker: string | undefined;
    for (;;) {
      const l = await client.send(
        new ListPartsCommand({
          Bucket: masters,
          Key: key,
          UploadId: uploadId,
          PartNumberMarker: marker,
        }),
      );
      for (const p of l.Parts ?? [])
        parts.push({ n: p.PartNumber!, size: Number(p.Size ?? 0), etag: p.ETag! });
      if (!l.IsTruncated || !l.NextPartNumberMarker) return parts;
      marker = l.NextPartNumberMarker;
    }
  };
  const abortUpload = async (key: string) => {
    const id = await openUpload(key);
    if (id)
      await client.send(
        new AbortMultipartUploadCommand({ Bucket: masters, Key: key, UploadId: id }),
      );
  };
  return {
    masters,
    openUpload,
    listParts,
    abortUpload,
    createUpload: async (key: string, contentType: string) => {
      await client.send(
        new CreateMultipartUploadCommand({ Bucket: masters, Key: key, ContentType: contentType }),
      );
    },
    presignPart: (key: string, uploadId: string, n: number) =>
      getSignedUrl(
        client,
        new UploadPartCommand({ Bucket: masters, Key: key, UploadId: uploadId, PartNumber: n }),
        { expiresIn: 3600 },
      ),
    /** Joins the uploaded parts into the final file. */
    completeUpload: async (
      key: string,
      uploadId: string,
      parts: { n: number; etag: string }[],
    ): Promise<void> => {
      await client.send(
        new CompleteMultipartUploadCommand({
          Bucket: masters,
          Key: key,
          UploadId: uploadId,
          MultipartUpload: { Parts: parts.map((p) => ({ PartNumber: p.n, ETag: p.etag })) },
        }),
      );
    },
    /** Removes one asset's original upload and its converted files (exact key / asset prefix only). */
    deleteAsset: async (masterKey: string | null, assetId: string) => {
      if (masterKey) await abortUpload(masterKey);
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
