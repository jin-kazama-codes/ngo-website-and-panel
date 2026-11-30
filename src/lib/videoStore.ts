import { createClient } from '@supabase/supabase-js';

export const VIDEO_PRIMARY_SCHEMA = process.env.NEXT_PUBLIC_SUPABASE_SCHEMA || 'dev';
export const VIDEO_CANDIDATE_TABLES = ['video_upload', 'video_uploads', 'video upload'];
export const VIDEO_SCHEMAS =
  VIDEO_PRIMARY_SCHEMA === 'dev' ? ['dev', 'public'] : ['public', 'dev'];

export function getVideoSupabaseClient(schema: string) {
  const supabaseUrl =
    process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://tyiecstaywsocmqsabhg.supabase.co';
  const supabaseKey =
    process.env.SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    '';

  return createClient(supabaseUrl, supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    db: { schema },
  });
}

export function isVideoTableNotFoundError(error: any): boolean {
  if (!error) return false;
  const msg = error.message || '';
  return (
    (msg.includes('schema cache') && msg.includes('table')) ||
    (msg.includes('relation') && msg.includes('does not exist')) ||
    error.code === 'PGRST106' ||
    error.code === 'PGRST205' ||
    error.code === '42P01'
  );
}

export function deriveVideoThumbnailUrl(url: string): string {
  const trimmed = (url || '').trim();
  if (!trimmed) return '';
  if (
    trimmed.includes('res.cloudinary.com') &&
    /\.(mp4|mov|webm|mkv|avi|m4v)(\?.*)?$/i.test(trimmed)
  ) {
    return trimmed.replace(/\.(mp4|mov|webm|mkv|avi|m4v)(\?.*)?$/i, '.jpg');
  }
  return '';
}

export interface FetchVideoRowsResult {
  rows: Record<string, any>[];
  schema?: string;
  table?: string;
  tableMissing?: boolean;
  error?: string;
}

export async function fetchVideoRowsFromSupabase(options?: {
  category?: string | null;
}): Promise<FetchVideoRowsResult> {
  const hasKey = Boolean(
    process.env.SUPABASE_SECRET_KEY ||
      process.env.SUPABASE_SERVICE_ROLE_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );
  if (!hasKey) {
    return { rows: [] };
  }

  let primaryError: any = null;
  const category = options?.category;

  for (const schema of VIDEO_SCHEMAS) {
    const client = getVideoSupabaseClient(schema);

    for (const table of VIDEO_CANDIDATE_TABLES) {
      try {
        let query = client.from(table).select('*').order('created_at', { ascending: false });

        if (category && category !== 'all' && category !== 'All') {
          query = query.eq('category', category);
        }

        const { data, error } = await query;

        if (!error && Array.isArray(data)) {
          return {
            rows: data,
            schema,
            table,
          };
        }

        if (error && !isVideoTableNotFoundError(error)) {
          primaryError = error;
        } else if (error && !primaryError) {
          primaryError = error;
        }
      } catch (err: any) {
        primaryError = err;
      }
    }
  }

  if (primaryError && isVideoTableNotFoundError(primaryError)) {
    return {
      rows: [],
      tableMissing: true,
    };
  }

  return {
    rows: [],
    error: primaryError?.message,
  };
}
