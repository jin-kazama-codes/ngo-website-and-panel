import { NextResponse } from 'next/server';
import { generateCloudinarySignature, getCloudinaryConfigError } from '@/lib/cloudinary';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const folder = searchParams.get('folder') || 'ngo_videos';

    const configError = getCloudinaryConfigError();
    if (configError) {
      return NextResponse.json({
        success: false,
        configured: false,
        error: configError,
      }, { status: 400 });
    }

    const signData = generateCloudinarySignature(folder);
    return NextResponse.json({
      success: true,
      configured: true,
      data: signData,
    });
  } catch (err: any) {
    console.error('Error in GET /api/videos/sign:', err);
    return NextResponse.json({
      success: false,
      error: err?.message || 'Failed to generate upload signature',
    }, { status: 500 });
  }
}
