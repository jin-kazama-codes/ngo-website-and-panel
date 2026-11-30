import { VideoUpload } from '../types';
export type { VideoUpload };

export interface CloudinaryUploadResult {
  url: string;
  publicId: string;
  duration?: number;
  format?: string;
  bytes?: number;
  thumbnailUrl?: string;
}

export function mapVideoRow(row: Record<string, any>): VideoUpload {
  return {
    id: row.id,
    title: row.title || '',
    video_url: row.video_url || row.video_link || row.videoUrl || '',
    video_link: row.video_link || row.video_url || '',
    videoUrl: row.video_url || row.video_link || '',
    videoLink: row.video_link || row.video_url || '',
    public_id: row.public_id || row.cloudinary_public_id || '',
    cloudinary_public_id: row.cloudinary_public_id || row.public_id || '',
    description: row.description || row.extra_info || '',
    extra_info: row.extra_info || row.description || '',
    category: row.category || 'General',
    thumbnail_url: row.thumbnail_url || row.thumbnailUrl || '',
    thumbnailUrl: row.thumbnail_url || row.thumbnailUrl || '',
    duration: Number(row.duration) || 0,
    format: row.format || 'mp4',
    bytes: Number(row.bytes) || 0,
    uploaded_by: row.uploaded_by || row.uploadedBy || '',
    uploadedBy: row.uploaded_by || row.uploadedBy || '',
    uploaded_by_name: row.uploaded_by_name || row.uploadedByName || '',
    uploadedByName: row.uploaded_by_name || row.uploadedByName || '',
    uploaded_by_role: row.uploaded_by_role || row.uploadedByRole || '',
    uploadedByRole: row.uploaded_by_role || row.uploadedByRole || '',
    status: row.status || 'active',
    created_at: row.created_at || row.createdAt || '',
    createdAt: row.created_at || row.createdAt || '',
    updated_at: row.updated_at || row.updatedAt || '',
    updatedAt: row.updated_at || row.updatedAt || '',
  };
}

/**
 * Normalize uploader role for home-screen admin video eligibility.
 */
export function normalizeAdminVideoRole(
  role?: string | null
): 'super_admin' | 'executive_admin' | '' {
  const raw = String(role || '')
    .toLowerCase()
    .trim()
    .replace(/[\s-]+/g, '_');
  if (!raw) return '';
  if (raw === 'super_admin' || raw === 'superadmin' || raw.includes('super')) {
    return 'super_admin';
  }
  if (
    raw === 'executive_admin' ||
    raw === 'executiveadmin' ||
    raw.includes('executive')
  ) {
    return 'executive_admin';
  }
  return '';
}

/**
 * Return only active videos with valid URLs uploaded by Super Admin or Executive Admin.
 */
export function filterHomeVideos(videos: VideoUpload[]): VideoUpload[] {
  return (videos || []).filter((video) => {
    const videoUrl = (
      video.video_url ||
      video.video_link ||
      video.videoUrl ||
      video.videoLink ||
      ''
    ).trim();
    if (!videoUrl) return false;

    const status = String(video.status || 'active').toLowerCase().trim();
    if (status !== 'active') return false;

    return normalizeAdminVideoRole(video.uploaded_by_role || video.uploadedByRole) !== '';
  });
}

/**
 * Fetch all uploaded videos from Supabase
 */
export async function getVideoUploads(category?: string): Promise<{
  videos: VideoUpload[];
  tableMissing?: boolean;
  message?: string;
  ok: boolean;
}> {
  try {
    const url = category && category !== 'all' ? `/api/videos?category=${encodeURIComponent(category)}` : '/api/videos';
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP error ${res.status}`);
    const json = await res.json();
    return {
      videos: (json.data || []).map(mapVideoRow),
      tableMissing: Boolean(json.tableMissing),
      message: json.message,
      ok: Boolean(json.success !== false),
    };
  } catch (err: any) {
    console.error('getVideoUploads error:', err);
    return { videos: [], message: err?.message, ok: false };
  }
}

/**
 * Save new video metadata to Supabase
 */
export async function createVideoUpload(video: Partial<VideoUpload>): Promise<VideoUpload> {
  const payload = {
    title: video.title,
    video_url: video.video_url || video.videoUrl || video.video_link || video.videoLink,
    video_link: video.video_link || video.video_url || video.videoUrl,
    public_id: video.public_id || video.cloudinary_public_id || '',
    cloudinary_public_id: video.cloudinary_public_id || video.public_id || '',
    description: video.description || (typeof video.extra_info === 'string' ? video.extra_info : ''),
    extra_info: video.extra_info || video.description || '',
    category: video.category || 'General',
    thumbnail_url: video.thumbnail_url || video.thumbnailUrl || '',
    duration: video.duration || 0,
    format: video.format || 'mp4',
    bytes: video.bytes || 0,
    uploaded_by: video.uploaded_by || video.uploadedBy || '',
    uploaded_by_name: video.uploaded_by_name || video.uploadedByName || '',
    uploaded_by_role: video.uploaded_by_role || video.uploadedByRole || '',
    status: video.status || 'active',
  };

  const res = await fetch('/api/videos', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const json = await res.json();
  if (!res.ok || !json.success) {
    const errorMsg = json.error || 'Failed to save video in Supabase';
    const hintMsg = json.hint ? ` (${json.hint})` : '';
    throw new Error(errorMsg + hintMsg);
  }

  return mapVideoRow(json.data);
}

/**
 * Update video metadata in Supabase
 */
export async function updateVideoUpload(id: string, updates: Partial<VideoUpload>): Promise<VideoUpload> {
  const res = await fetch('/api/videos', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id, ...updates }),
  });

  const json = await res.json();
  if (!res.ok || !json.success) {
    throw new Error(json.error || 'Failed to update video record');
  }

  return mapVideoRow(json.data);
}

/**
 * Delete a video from Supabase (and Cloudinary asset)
 */
export async function deleteVideoUpload(id: string, publicId?: string): Promise<void> {
  const query = new URLSearchParams({ id });
  if (publicId) query.set('public_id', publicId);

  const res = await fetch(`/api/videos?${query.toString()}`, {
    method: 'DELETE',
  });

  const json = await res.json();
  if (!res.ok || !json.success) {
    throw new Error(json.error || 'Failed to delete video');
  }
}

class DirectUploadClientError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DirectUploadClientError';
  }
}

function postFormDataWithProgress(
  url: string,
  formData: FormData,
  onProgress?: (percent: number) => void,
  networkErrorMessage: string = 'Network error during video upload'
): Promise<{ status: number; data: Record<string, any> }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    };

    xhr.onload = () => {
      let parsed: Record<string, any> | null = null;
      try {
        parsed = JSON.parse(xhr.responseText);
      } catch {
        parsed = null;
      }

      if (xhr.status >= 200 && xhr.status < 300) {
        if (!parsed) {
          return reject(new Error('Failed to parse upload response'));
        }
        return resolve({ status: xhr.status, data: parsed });
      }

      const errMessage =
        parsed?.error?.message ||
        (typeof parsed?.error === 'string' ? parsed.error : '') ||
        `Upload failed with HTTP status ${xhr.status}`;

      if (xhr.status >= 400 && xhr.status < 500) {
        const formattedMessage =
          xhr.status === 401 || errMessage.includes('Invalid Signature')
            ? `Cloudinary authentication failed (${errMessage}). Check CLOUDINARY_API_SECRET in your .env file and restart the server.`
            : errMessage;
        return reject(new DirectUploadClientError(formattedMessage));
      }

      reject(new Error(errMessage));
    };

    xhr.onerror = () => reject(new Error(networkErrorMessage));
    xhr.open('POST', url, true);
    xhr.send(formData);
  });
}

/**
 * Upload video file to Cloudinary with live progress tracking
 * Uses direct client-to-Cloudinary upload if signature is available,
 * or falls back to server-side Next.js route /api/videos/upload.
 */
export async function uploadVideoToCloudinary(
  file: File,
  onProgress?: (percent: number) => void,
  folder: string = 'ngo_videos'
): Promise<CloudinaryUploadResult> {
  // Check file size (warn if > 150MB)
  if (file.size > 150 * 1024 * 1024) {
    throw new Error('Video file size exceeds maximum limit of 150MB.');
  }

  // Step 1: Try getting signed parameters for direct upload to Cloudinary
  try {
    const signRes = await fetch(`/api/videos/sign?folder=${encodeURIComponent(folder)}`);
    const signJson = await signRes.json().catch(() => null);

    if (!signRes.ok) {
      // Do not upload the file to /api/videos/upload when server config itself is invalid
      if ((signRes.status >= 400 && signRes.status < 500) || signJson?.configured === false) {
        throw new DirectUploadClientError(
          signJson?.error || 'Cloudinary is not configured on the server.'
        );
      }
    } else if (signJson?.success && signJson?.data) {
      const { timestamp, signature, apiKey, cloudName, folder: signedFolder } = signJson.data;
      const formData = new FormData();
      formData.append('file', file);
      formData.append('api_key', apiKey);
      formData.append('timestamp', String(timestamp));
      formData.append('signature', signature);
      formData.append('folder', signedFolder);

      const { data } = await postFormDataWithProgress(
        `https://api.cloudinary.com/v1_1/${cloudName}/video/upload`,
        formData,
        onProgress,
        'Network error during Cloudinary video upload'
      );

      const thumb = data.secure_url ? data.secure_url.replace(/\.[^/.]+$/, '.jpg') : '';
      return {
        url: data.secure_url,
        publicId: data.public_id,
        duration: data.duration,
        format: data.format,
        bytes: data.bytes,
        thumbnailUrl: thumb,
      };
    }
  } catch (signErr) {
    if (signErr instanceof DirectUploadClientError) {
      throw signErr;
    }
    console.warn('Direct Cloudinary sign attempt failed, trying server-side upload:', signErr);
  }

  // Step 2: Fallback to server-side upload endpoint
  const formData = new FormData();
  formData.append('file', file);
  formData.append('folder', folder);

  const { data: json } = await postFormDataWithProgress(
    '/api/videos/upload',
    formData,
    onProgress,
    'Network error during video upload'
  );

  if (json.success && json.data) {
    return {
      url: json.data.url,
      publicId: json.data.public_id,
      duration: json.data.duration,
      format: json.data.format,
      bytes: json.data.bytes,
      thumbnailUrl: json.data.thumbnail_url,
    };
  }

  throw new Error(json.error || 'Server video upload failed');
}
