import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { deleteCloudinaryAsset } from '@/lib/cloudinary';
import {
  VIDEO_CANDIDATE_TABLES as CANDIDATE_TABLES,
  VIDEO_SCHEMAS as SCHEMAS,
  deriveVideoThumbnailUrl,
  fetchVideoRowsFromSupabase,
  getVideoSupabaseClient as getSupabaseClient,
  isVideoTableNotFoundError as isTableNotFoundError,
} from '@/lib/videoStore';

export const dynamic = 'force-dynamic';

function revalidateHomeSafely() {
  try {
    revalidatePath('/');
  } catch (err) {
    console.warn('revalidatePath("/") warning:', err);
  }
}

// GET: Retrieve all video uploads
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const category = searchParams.get('category');

    const result = await fetchVideoRowsFromSupabase({ category });

    if (result.tableMissing) {
      return NextResponse.json({
        success: true,
        data: [],
        tableMissing: true,
        message: "Table 'video_upload' not found in Supabase. Please run the migration script 'src/data/create_video_upload_table.sql'.",
      });
    }

    return NextResponse.json({
      success: true,
      data: result.rows,
      schema: result.schema,
      table: result.table,
      error: result.error,
    });
  } catch (err: any) {
    console.error('Error in GET /api/videos:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to fetch videos' },
      { status: 500 }
    );
  }
}

// POST: Add a new video record
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const {
      title,
      video_url,
      videoUrl,
      video_link,
      videoLink,
      public_id,
      cloudinary_public_id,
      description,
      extra_info,
      extraInfo,
      category = 'General',
      thumbnail_url,
      thumbnailUrl,
      duration = 0,
      format = 'mp4',
      bytes = 0,
      uploaded_by = '',
      uploadedBy = '',
      uploaded_by_name = '',
      uploadedByName = '',
      uploaded_by_role = '',
      uploadedByRole = '',
      status = 'active',
    } = body;

    const actualVideoUrl = video_url || videoUrl || video_link || videoLink;
    if (!title || !actualVideoUrl) {
      return NextResponse.json(
        { success: false, error: 'Video title and video URL are required.' },
        { status: 400 }
      );
    }

    const payload: Record<string, any> = {
      id: `vid-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      title: title.trim(),
      video_url: actualVideoUrl.trim(),
      video_link: actualVideoUrl.trim(),
      public_id: public_id || cloudinary_public_id || '',
      cloudinary_public_id: public_id || cloudinary_public_id || '',
      description: description || (typeof extra_info === 'string' ? extra_info : '') || (typeof extraInfo === 'string' ? extraInfo : ''),
      extra_info: typeof extra_info === 'object' ? JSON.stringify(extra_info) : (extra_info || extraInfo || description || ''),
      category: category || 'General',
      thumbnail_url: thumbnail_url || thumbnailUrl || deriveVideoThumbnailUrl(actualVideoUrl),
      duration: Number(duration) || 0,
      format: format || 'mp4',
      bytes: Number(bytes) || 0,
      uploaded_by: uploaded_by || uploadedBy || '',
      uploaded_by_name: uploaded_by_name || uploadedByName || 'Admin',
      uploaded_by_role: uploaded_by_role || uploadedByRole || 'super_admin',
      status: status || 'active',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    let lastError: any = null;

    // Try saving across schemas and candidate tables
    for (const schema of SCHEMAS) {
      const client = getSupabaseClient(schema);

      for (const table of CANDIDATE_TABLES) {
        try {
          const { data, error } = await client
            .from(table)
            .insert(payload)
            .select()
            .single();

          if (!error && data) {
            revalidateHomeSafely();
            return NextResponse.json({
              success: true,
              data,
              schema,
              table,
            });
          }

          if (error) {
            lastError = error;
            // If some optional columns don't exist in existing table, try sanitized minimal insert
            if (!isTableNotFoundError(error)) {
              const minimalPayload = {
                id: payload.id,
                title: payload.title,
                video_url: payload.video_url,
                description: payload.description,
                extra_info: payload.extra_info,
                category: payload.category,
                thumbnail_url: payload.thumbnail_url,
                uploaded_by: payload.uploaded_by,
                uploaded_by_name: payload.uploaded_by_name,
                uploaded_by_role: payload.uploaded_by_role,
                status: payload.status,
              };
              const retryRes = await client.from(table).insert(minimalPayload).select().single();
              if (!retryRes.error && retryRes.data) {
                revalidateHomeSafely();
                return NextResponse.json({
                  success: true,
                  data: retryRes.data,
                  schema,
                  table,
                });
              }
            }
          }
        } catch (err: any) {
          lastError = err;
        }
      }
    }

    return NextResponse.json(
      {
        success: false,
        error: lastError?.message || 'Failed to save video in Supabase table',
        hint: isTableNotFoundError(lastError)
          ? "Please run the migration script 'src/data/create_video_upload_table.sql' in your Supabase SQL Editor."
          : undefined,
      },
      { status: 500 }
    );
  } catch (err: any) {
    console.error('Error in POST /api/videos:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Server error saving video' },
      { status: 500 }
    );
  }
}

// PUT: Update an existing video record
export async function PUT(request: Request) {
  try {
    const body = await request.json();
    const { id, ...updates } = body;

    if (!id) {
      return NextResponse.json({ success: false, error: 'Video ID is required.' }, { status: 400 });
    }

    const payload = {
      ...updates,
      updated_at: new Date().toISOString(),
    };

    let lastError: any = null;

    for (const schema of SCHEMAS) {
      const client = getSupabaseClient(schema);

      for (const table of CANDIDATE_TABLES) {
        try {
          const { data, error } = await client
            .from(table)
            .update(payload)
            .eq('id', id)
            .select()
            .single();

          if (!error && data) {
            revalidateHomeSafely();
            return NextResponse.json({ success: true, data });
          }
          if (error) lastError = error;
        } catch (err: any) {
          lastError = err;
        }
      }
    }

    return NextResponse.json(
      { success: false, error: lastError?.message || 'Failed to update video record' },
      { status: 500 }
    );
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message || 'Failed to update video' }, { status: 500 });
  }
}

// DELETE: Delete a video record and optionally its Cloudinary asset
export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    const publicId = searchParams.get('public_id') || searchParams.get('publicId');

    if (!id) {
      return NextResponse.json({ success: false, error: 'Video ID is required' }, { status: 400 });
    }

    // Try deleting from Cloudinary if public_id provided
    if (publicId) {
      await deleteCloudinaryAsset(publicId).catch((e) =>
        console.warn('Cloudinary asset removal error (ignored):', e)
      );
    }

    let deleted = false;
    let lastError: any = null;

    for (const schema of SCHEMAS) {
      const client = getSupabaseClient(schema);

      for (const table of CANDIDATE_TABLES) {
        try {
          const { error } = await client.from(table).delete().eq('id', id);
          if (!error) {
            deleted = true;
            break;
          } else {
            lastError = error;
          }
        } catch (err: any) {
          lastError = err;
        }
      }
      if (deleted) break;
    }

    if (!deleted && lastError) {
      return NextResponse.json({ success: false, error: lastError?.message }, { status: 500 });
    }

    revalidateHomeSafely();
    return NextResponse.json({ success: true, message: 'Video deleted successfully' });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message || 'Failed to delete video' }, { status: 500 });
  }
}
