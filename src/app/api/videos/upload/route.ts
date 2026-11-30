import { NextResponse } from 'next/server';
import { uploadVideoBuffer, getCloudinaryConfigError } from '@/lib/cloudinary';

export const dynamic = 'force-dynamic';
export const maxDuration = 120; // 2 minutes for video uploads

export async function POST(request: Request) {
  try {
    const configError = getCloudinaryConfigError();
    if (configError) {
      return NextResponse.json(
        {
          success: false,
          error: configError,
        },
        { status: 400 }
      );
    }

    const formData = await request.formData();
    const file = formData.get('file') as File | null;
    const folder = (formData.get('folder') as string) || 'ngo_videos';

    if (!file) {
      return NextResponse.json(
        { success: false, error: 'No video file provided' },
        { status: 400 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const result = await uploadVideoBuffer(buffer, file.name, folder);

    return NextResponse.json({
      success: true,
      data: {
        url: result.secure_url,
        public_id: result.public_id,
        duration: result.duration,
        format: result.format,
        bytes: result.bytes,
        thumbnail_url: result.thumbnail_url,
      },
    });
  } catch (err: any) {
    console.error('Error in POST /api/videos/upload:', err);
    const status =
      typeof err?.http_code === 'number' && err.http_code >= 400 && err.http_code < 600
        ? err.http_code
        : 500;
    const rawMessage = err?.message || 'Video upload to Cloudinary failed';
    const message =
      status === 401 || /Invalid Signature/i.test(rawMessage)
        ? `Cloudinary authentication failed (${rawMessage}). Verify CLOUDINARY_API_SECRET matches CLOUDINARY_API_KEY in your .env file and restart the server.`
        : rawMessage;

    return NextResponse.json(
      { success: false, error: message },
      { status }
    );
  }
}
