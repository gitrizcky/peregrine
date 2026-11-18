import "server-only";
import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

/**
 * Cloudflare R2 (S3-compatible) object storage. The bucket stays private: browsers upload with a short-lived
 * presigned PUT and download with a short-lived presigned GET, both issued only after an access check.
 * Without the R2_* variables, file uploads are reported as unavailable instead of failing at runtime.
 */
export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;
const URL_TTL_SECONDS = 300;

let client: S3Client | null = null;

export function isStorageConfigured() {
  return Boolean(process.env.R2_ACCOUNT_ID && process.env.R2_ACCESS_KEY_ID && process.env.R2_SECRET_ACCESS_KEY && process.env.R2_BUCKET);
}

function r2() {
  if (!isStorageConfigured()) throw new Error("File storage is not configured.");
  return (client ??= new S3Client({
    region: "auto",
    endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: process.env.R2_ACCESS_KEY_ID!, secretAccessKey: process.env.R2_SECRET_ACCESS_KEY! },
  }));
}

const bucket = () => process.env.R2_BUCKET!;

/** The browser PUTs the file to this URL. Content type and length are signed, so they cannot be changed. */
export function createUploadUrl(key: string, contentType: string, contentLength: number) {
  return getSignedUrl(r2(), new PutObjectCommand({ Bucket: bucket(), Key: key, ContentType: contentType, ContentLength: contentLength }), {
    expiresIn: URL_TTL_SECONDS,
  });
}

/** Forces a download with the original filename so uploaded HTML/SVG is never rendered on our origin. */
export function createDownloadUrl(key: string, filename: string) {
  const safeName = filename.replace(/["\\\r\n]/g, "_");
  return getSignedUrl(
    r2(),
    new GetObjectCommand({
      Bucket: bucket(),
      Key: key,
      ResponseContentDisposition: `attachment; filename="${safeName}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
    }),
    { expiresIn: URL_TTL_SECONDS },
  );
}

/** Returns the stored size, or null when the object does not exist. */
export async function objectSize(key: string) {
  try {
    const head = await r2().send(new HeadObjectCommand({ Bucket: bucket(), Key: key }));
    return head.ContentLength ?? 0;
  } catch (error) {
    const status = (error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode;
    if (status === 404) return null;
    throw error;
  }
}

export async function deleteObject(key: string) {
  await r2().send(new DeleteObjectCommand({ Bucket: bucket(), Key: key }));
}

/** Raster images only. SVG is excluded because it can carry script. */
const INLINE_IMAGE_TYPES = ["image/png", "image/jpeg", "image/gif", "image/webp"];
export const isInlineImageType = (mimeType: string | null) => INLINE_IMAGE_TYPES.includes(mimeType ?? "");

/** Presigned GET that renders in an <img>. Content type is pinned so the browser never sniffs it as something else. */
export function createInlineImageUrl(key: string, mimeType: string) {
  return getSignedUrl(r2(), new GetObjectCommand({ Bucket: bucket(), Key: key, ResponseContentType: mimeType, ResponseContentDisposition: "inline" }), {
    expiresIn: URL_TTL_SECONDS,
  });
}
