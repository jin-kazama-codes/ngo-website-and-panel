import { v2 as cloudinary } from 'cloudinary';

function stripSurroundingQuotes(value: string): string {
  const trimmed = value.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

function getCloudinaryCredentials() {
  const cloudName = stripSurroundingQuotes(
    process.env.CLOUDINARY_CLOUD_NAME ||
      process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME ||
      ''
  );
  const apiKey = stripSurroundingQuotes(
    process.env.CLOUDINARY_API_KEY ||
      process.env.NEXT_PUBLIC_CLOUDINARY_API_KEY ||
      ''
  );
  const apiSecret = stripSurroundingQuotes(process.env.CLOUDINARY_API_SECRET || '');

  return { cloudName, apiKey, apiSecret };
}

/**
 * Validates server-side Cloudinary credentials and returns a descriptive error if invalid.
 */
export function getCloudinaryConfigError(): string | null {
  const { cloudName, apiKey, apiSecret } = getCloudinaryCredentials();

  if (!cloudName) {
    return 'Cloudinary cloud name is missing. Set CLOUDINARY_CLOUD_NAME in your .env file.';
  }
  if (!apiKey) {
    return 'Cloudinary API key is missing. Set CLOUDINARY_API_KEY in your .env file.';
  }
  if (!apiSecret) {
    return 'Cloudinary API secret is missing. Set CLOUDINARY_API_SECRET in your .env file.';
  }
  // Common setup mistake: pasting the numeric API key into both API_KEY and API_SECRET
  if (apiSecret === apiKey) {
    return 'Invalid Cloudinary configuration: CLOUDINARY_API_SECRET is set to the same value as CLOUDINARY_API_KEY. Copy your actual API Secret from Cloudinary Console -> Settings -> API Keys into CLOUDINARY_API_SECRET and restart the Next.js server.';
  }
  if (/^(your_|replace_|example|placeholder)/i.test(apiSecret)) {
    return 'CLOUDINARY_API_SECRET still contains a placeholder value. Replace it with your actual Cloudinary API Secret and restart the Next.js server.';
  }

  return null;
}

function ensureCloudinaryConfigured() {
  const configError = getCloudinaryConfigError();
  if (configError) {
    throw new Error(configError);
  }

  const creds = getCloudinaryCredentials();
  cloudinary.config({
    cloud_name: creds.cloudName,
    api_key: creds.apiKey,
    api_secret: creds.apiSecret,
    secure: true,
  });

  return creds;
}

/**
 * Checks whether server-side Cloudinary credentials are fully and validly configured.
 */
export function isCloudinaryConfigured(): boolean {
  return getCloudinaryConfigError() === null;
}

/**
 * Public Cloudinary configuration safe for client-side use.
 */
export function getCloudinaryClientConfig() {
  const { cloudName, apiKey } = getCloudinaryCredentials();
  return {
    cloudName,
    apiKey,
    uploadPreset: stripSurroundingQuotes(process.env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET || ''),
    isConfigured: isCloudinaryConfigured(),
  };
}

/**
 * Generates signed parameters for direct client-to-Cloudinary upload.
 */
export function generateCloudinarySignature(
  folder: string = 'ngo_videos',
  extraParams: Record<string, any> = {}
) {
  const { cloudName, apiKey, apiSecret } = ensureCloudinaryConfigured();

  const timestamp = Math.floor(Date.now() / 1000);
  const paramsToSign: Record<string, any> = {
    folder,
    timestamp,
    ...extraParams,
  };

  const signature = cloudinary.utils.api_sign_request(
    paramsToSign,
    apiSecret
  );

  return {
    timestamp,
    signature,
    apiKey,
    cloudName,
    folder,
  };
}

function buildSafePublicId(filename?: string): string | undefined {
  if (!filename) return undefined;
  const baseName = filename
    .replace(/\.[^/.]+$/, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');

  if (!baseName) return undefined;
  return `${baseName}_${Date.now().toString(36)}`;
}

const CHUNKED_UPLOAD_THRESHOLD_BYTES = 20 * 1024 * 1024;

/**
 * Uploads a video buffer directly using Cloudinary SDK stream.
 */
export async function uploadVideoBuffer(
  buffer: Buffer,
  filename?: string,
  folder: string = 'ngo_videos'
): Promise<{
  secure_url: string;
  public_id: string;
  duration?: number;
  format?: string;
  bytes?: number;
  thumbnail_url?: string;
  width?: number;
  height?: number;
}> {
  ensureCloudinaryConfigured();

  const uploadOptions = {
    resource_type: 'video' as const,
    folder,
    public_id: buildSafePublicId(filename),
    chunk_size: 6000000,
  };

  return new Promise((resolve, reject) => {
    const callback = (error: any, result: any) => {
      if (error || !result) {
        return reject(error || new Error('Upload failed with no result'));
      }

      // Generate thumbnail by replacing video extension with .jpg
      const thumbUrl = result.secure_url
        ? result.secure_url.replace(/\.[^/.]+$/, '.jpg')
        : '';

      resolve({
        secure_url: result.secure_url,
        public_id: result.public_id,
        duration: result.duration,
        format: result.format,
        bytes: result.bytes,
        thumbnail_url: thumbUrl,
        width: result.width,
        height: result.height,
      });
    };

    const uploadStream =
      buffer.length > CHUNKED_UPLOAD_THRESHOLD_BYTES
        ? cloudinary.uploader.upload_chunked_stream(uploadOptions, callback)
        : cloudinary.uploader.upload_stream(uploadOptions, callback);

    uploadStream.end(buffer);
  });
}

/**
 * Deletes a video asset from Cloudinary by public ID.
 */
export async function deleteCloudinaryAsset(publicId: string): Promise<boolean> {
  if (!isCloudinaryConfigured() || !publicId) return false;
  try {
    ensureCloudinaryConfigured();
    const res = await cloudinary.uploader.destroy(publicId, { resource_type: 'video' });
    return res?.result === 'ok';
  } catch (err) {
    console.warn('Failed to delete asset from Cloudinary:', err);
    return false;
  }
}

export { cloudinary };
