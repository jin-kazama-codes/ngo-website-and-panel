import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';

// Removed DEFAULT_CAMPAIGNS

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const category = searchParams.get('category');
  const city = searchParams.get('city');
  const zakatOnly = searchParams.get('zakatOnly') === 'true';
  const status = searchParams.get('status');

  try {
    let query = supabaseAdmin.from('campaigns').select('*');

    if (status && status !== 'all') {
      if (status === 'active') {
        query = query.or('status.eq.active,status.eq.approved,status.eq.pending,status.is.null');
      } else {
        query = query.eq('status', status);
      }
    }

    if (category && category !== 'All') {
      if (category === 'Zakat') {
        query = query.eq('is_zakat_eligible', true);
      } else {
        query = query.eq('category', category);
      }
    }

    if (zakatOnly) {
      query = query.eq('is_zakat_eligible', true);
    }

    if (city && city !== 'All') {
      query = query.eq('city', city);
    }

    query = query.order('created_at', { ascending: false });

    const { data, error } = await query;
    if (error) throw error;

    let results = data ?? [];

    function getItemTimestamp(item: any): number {
      const dateStr = item.created_at || item.created_date;
      if (dateStr) {
        const t = new Date(dateStr).getTime();
        if (!isNaN(t) && t > 0) return t;
      }
      const idStr = String(item.id || '');
      const match13 = idStr.match(/camp_(\d{13})/);
      if (match13) return parseInt(match13[1], 10);
      const match10 = idStr.match(/camp_(\d{10})/);
      if (match10) return parseInt(match10[1], 10) * 1000;
      return 0;
    }

    // Sort results by latest created date / timestamp first
    results.sort((a: any, b: any) => {
      const timeA = getItemTimestamp(a);
      const timeB = getItemTimestamp(b);
      return timeB - timeA;
    });

    // Compute dynamic days_left and resolve created_by, created_date, and video_url
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    results = results.map((camp: any) => {
      let campCreatedBy = camp.created_by || camp.createdBy;
      let campCreatedDate = camp.created_date || camp.createdDate;
      const meta = Array.isArray(camp.documents)
        ? camp.documents.find((d: any) => d && d.title === '__meta__')
        : null;
      if ((!campCreatedBy || !campCreatedDate) && meta) {
        if (!campCreatedBy && meta.created_by) campCreatedBy = meta.created_by;
        if (!campCreatedDate && meta.created_date) campCreatedDate = meta.created_date;
      }

      const hasColumnVideoUrl = camp.video_url !== undefined && camp.video_url !== null;
      let campVideoUrl = hasColumnVideoUrl ? String(camp.video_url) : String(camp.videoUrl || '');
      if (!hasColumnVideoUrl && !campVideoUrl && meta?.video_url) {
        campVideoUrl = String(meta.video_url);
      }

      let daysLeftVal = 30;
      if (camp.end_date) {
        const end = new Date(camp.end_date);
        end.setHours(0, 0, 0, 0);
        const diffMs = end.getTime() - today.getTime();
        daysLeftVal = Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
      } else if (camp.created_at || campCreatedDate) {
        const created = new Date(camp.created_at || campCreatedDate);
        if (!isNaN(created.getTime())) {
          const staticDays = Number(camp.days_left || 30);
          const end = new Date(created);
          end.setDate(end.getDate() + staticDays);
          end.setHours(0, 0, 0, 0);
          const diffMs = end.getTime() - today.getTime();
          daysLeftVal = Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
        }
      }

      return {
        ...camp,
        created_by: campCreatedBy || 'admin',
        created_date: campCreatedDate || (camp.created_at ? new Date(camp.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })),
        video_url: campVideoUrl,
        days_left: daysLeftVal,
      };
    });

    return NextResponse.json({ success: true, data: results });
  } catch (err: any) {
    console.error('Error in GET /api/campaigns:', err);
    return NextResponse.json(
      { success: true, data: [], warning: err?.message },
      { status: 200 }
    );
  }
}

const NUMBER_WORDS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];

function formatImagesToJsonb(urls: unknown): Record<string, string> {
  let list: string[] = [];
  if (Array.isArray(urls)) {
    list = urls.map(String).map(s => s.trim()).filter(Boolean);
  } else if (urls && typeof urls === 'object') {
    list = Object.values(urls as Record<string, unknown>).map(String).map(s => s.trim()).filter(Boolean);
  } else if (typeof urls === 'string' && urls.trim()) {
    list = urls.split(',').map(s => s.trim()).filter(Boolean);
  }
  const obj: Record<string, string> = {};
  list.forEach((url, index) => {
    const key = index < NUMBER_WORDS.length ? `${NUMBER_WORDS[index]}_image` : `image_${index + 1}`;
    obj[key] = url;
  });
  return obj;
}

const OPTIONAL_CAMPAIGN_COLUMNS = ['created_by', 'created_date', 'video_url'] as const;

/**
 * Retries a Supabase write after stripping any optional column that does not exist yet in the target schema.
 */
async function executeWithMissingColumnFallback<T>(
  initialPayload: Record<string, any>,
  runner: (payload: Record<string, any>) => Promise<{ data: T | null; error: any }>
): Promise<{ data: T | null; error: any; strippedColumns: string[] }> {
  const workingPayload = { ...initialPayload };
  const strippedColumns: string[] = [];
  let result = await runner(workingPayload);

  for (let attempt = 0; attempt < OPTIONAL_CAMPAIGN_COLUMNS.length && result.error; attempt++) {
    const errMsg = String(result.error.message || '');
    const missingCol = OPTIONAL_CAMPAIGN_COLUMNS.find(
      (col) => col in workingPayload && errMsg.includes(col)
    );
    if (!missingCol) break;

    delete workingPayload[missingCol];
    strippedColumns.push(missingCol);
    result = await runner(workingPayload);
  }

  return { ...result, strippedColumns };
}

export async function POST(request: Request) {
  try {
    const body = await request.json();

    const nowIso = new Date().toISOString();
    const rawImages = [body.mainImage, ...(body.galleryImages || [])].filter(Boolean);
    const mainImageJsonb = formatImagesToJsonb(rawImages.length > 0 ? rawImages : body.main_image);

    const createdBy = body.createdBy || body.created_by || 'admin';
    const createdDate = body.createdDate || body.created_date || new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    const videoUrl = String(body.videoUrl ?? body.video_url ?? '').trim();

    // Store createdBy, createdDate & video_url inside documents JSONB as __meta__ so they persist even if table columns don't exist yet
    const userDocs = Array.isArray(body.documents) ? body.documents : [];
    const metaDoc: Record<string, any> = {
      title: '__meta__',
      url: '#',
      verifiedBy: 'System',
      created_by: createdBy,
      created_date: createdDate,
    };
    if (videoUrl) {
      metaDoc.video_url = videoUrl;
    }
    const documentsWithMeta = [
      ...userDocs.filter((d: any) => d && d.title !== '__meta__'),
      metaDoc,
    ];

    const newCampaign: any = {
      id: body.id || `camp_${Date.now()}`,
      title: body.title,
      category: body.category,
      community_id: body.communityId || body.community_id,
      community_name: body.communityName || body.community_name,
      city: body.city,
      beneficiary_name: body.beneficiaryName || body.beneficiary_name,
      beneficiary_relation: body.beneficiaryRelation || body.beneficiary_relation,
      goal_inr: body.goalINR || body.goal_inr,
      raised_inr: body.raisedINR || body.raised_inr || 0,
      donors_count: body.donorsCount || body.donors_count || 0,
      days_left: body.daysLeft || body.days_left || 30,
      end_date: (() => {
        const d = new Date();
        d.setDate(d.getDate() + (body.daysLeft || body.days_left || 30));
        return d.toISOString().split('T')[0]; // YYYY-MM-DD
      })(),
      is_verified: body.isVerified !== undefined ? body.isVerified : true,
      is_zakat_eligible: body.isZakatEligible !== undefined ? body.isZakatEligible : false,
      is_sadqa_eligible: body.isSadqaEligible !== undefined ? body.isSadqaEligible : false,
      is_fitrah_eligible: body.isFitrahEligible !== undefined ? body.isFitrahEligible : false,
      is_urgent: body.isUrgent !== undefined ? body.isUrgent : false,
      main_image: mainImageJsonb,
      video_url: videoUrl,
      story: body.story,
      documents: documentsWithMeta,
      created_by: createdBy,
      created_date: createdDate,
      created_at: nowIso,
      status: body.status || 'active',
    };

    const { data, error, strippedColumns } = await executeWithMissingColumnFallback(
      newCampaign,
      async (payload) =>
        supabaseAdmin
          .from('campaigns')
          .insert(payload)
          .select()
          .single()
    );

    if (error) {
      console.error('Supabase error inserting campaign:', error);
      // Fallback return created object if DB insert failed
      return NextResponse.json({
        success: true,
        data: { ...newCampaign, created_by: createdBy, created_date: createdDate, video_url: videoUrl },
        warning: error.message,
      });
    }

    const resData = {
      ...(data || newCampaign),
      created_by: (data as any)?.created_by || createdBy,
      created_date: (data as any)?.created_date || createdDate,
      video_url: (data as any)?.video_url !== undefined ? (data as any).video_url : videoUrl,
    };

    return NextResponse.json({
      success: true,
      data: resData,
      ...(strippedColumns.includes('video_url') ? { videoColumnMissing: true } : {}),
    });
  } catch (err: any) {
    console.error('Error in POST /api/campaigns:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to create campaign' },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const body = await request.json();
    if (!body.id) {
      return NextResponse.json({ success: false, error: 'Campaign ID is required' }, { status: 400 });
    }

    // Fetch existing campaign first to check status transition & existing metadata
    const { data: existingCamp } = await supabaseAdmin
      .from('campaigns')
      .select('status, community_id, documents')
      .eq('id', body.id)
      .maybeSingle();

    const hasVideoUpdate = body.videoUrl !== undefined || body.video_url !== undefined;
    const nextVideoUrl = hasVideoUpdate ? String(body.videoUrl ?? body.video_url ?? '').trim() : undefined;

    const existingDocs = Array.isArray(existingCamp?.documents) ? existingCamp.documents : [];
    const existingMeta = existingDocs.find((d: any) => d && d.title === '__meta__') || {};

    const updatePayload: any = {};
    if (body.status !== undefined) updatePayload.status = body.status;
    if (body.is_verified !== undefined) updatePayload.is_verified = body.is_verified;
    if (body.title !== undefined) updatePayload.title = body.title;
    if (body.category !== undefined) updatePayload.category = body.category;
    if (body.communityId !== undefined) updatePayload.community_id = body.communityId;
    if (body.communityName !== undefined) updatePayload.community_name = body.communityName;
    if (body.city !== undefined) updatePayload.city = body.city;
    if (body.beneficiaryName !== undefined) updatePayload.beneficiary_name = body.beneficiaryName;
    if (body.beneficiaryRelation !== undefined) updatePayload.beneficiary_relation = body.beneficiaryRelation;
    if (body.goalINR !== undefined) updatePayload.goal_inr = body.goalINR;
    if (body.raisedINR !== undefined || body.raised_inr !== undefined) {
      updatePayload.raised_inr = body.raisedINR ?? body.raised_inr;
    }
    if (body.donorsCount !== undefined || body.donors_count !== undefined) {
      updatePayload.donors_count = body.donorsCount ?? body.donors_count;
    }
    if (body.isZakatEligible !== undefined) updatePayload.is_zakat_eligible = body.isZakatEligible;
    if (body.isSadqaEligible !== undefined) updatePayload.is_sadqa_eligible = body.isSadqaEligible;
    if (body.isFitrahEligible !== undefined) updatePayload.is_fitrah_eligible = body.isFitrahEligible;
    if (body.isUrgent !== undefined) updatePayload.is_urgent = body.isUrgent;
    if (body.mainImage !== undefined || body.galleryImages !== undefined || body.main_image !== undefined) {
      const rawImages = [body.mainImage, ...(body.galleryImages || [])].filter(Boolean);
      updatePayload.main_image = formatImagesToJsonb(rawImages.length > 0 ? rawImages : body.main_image);
    }
    if (hasVideoUpdate) {
      updatePayload.video_url = nextVideoUrl;
    }
    if (body.story !== undefined) updatePayload.story = body.story;
    if (body.createdBy !== undefined || body.created_by !== undefined) {
      updatePayload.created_by = body.createdBy || body.created_by;
    }
    if (body.createdDate !== undefined || body.created_date !== undefined) {
      updatePayload.created_date = body.createdDate || body.created_date;
    }
    if (body.documents !== undefined || hasVideoUpdate) {
      const userDocs = body.documents !== undefined
        ? (Array.isArray(body.documents) ? body.documents : [])
        : existingDocs;
      const metaDoc: Record<string, any> = {
        ...existingMeta,
        title: '__meta__',
        url: '#',
        verifiedBy: 'System',
        created_by: body.createdBy || body.created_by || existingMeta.created_by || 'admin',
        created_date: body.createdDate || body.created_date || existingMeta.created_date || new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
      };
      if (hasVideoUpdate) {
        if (nextVideoUrl) {
          metaDoc.video_url = nextVideoUrl;
        } else {
          delete metaDoc.video_url;
        }
      }
      updatePayload.documents = [
        ...userDocs.filter((d: any) => d && d.title !== '__meta__'),
        metaDoc,
      ];
    }
    if (body.daysLeft !== undefined || body.days_left !== undefined) {
      const days = body.daysLeft ?? body.days_left;
      updatePayload.days_left = days;
      // Recalculate end_date from today
      const d = new Date();
      d.setDate(d.getDate() + days);
      updatePayload.end_date = d.toISOString().split('T')[0];
    }

    const { data, error, strippedColumns } = await executeWithMissingColumnFallback(
      updatePayload,
      async (payload) =>
        supabaseAdmin
          .from('campaigns')
          .update(payload)
          .eq('id', body.id)
          .select()
          .maybeSingle()
    );

    if (error || !data) {
      console.warn('Supabase error updating campaign (or not found):', error?.message || 'No row found');
      // Fallback for mock mode or missing db record
      return NextResponse.json({
        success: true,
        data: { id: body.id, ...updatePayload },
        warning: error?.message || 'Record not found in DB'
      });
    }

    // Increment community active_campaigns count if status changed to active
    if (existingCamp && existingCamp.status !== 'active' && body.status === 'active' && existingCamp.community_id) {
      try {
        const { data: community } = await supabaseAdmin
          .from('communities')
          .select('active_campaigns')
          .eq('id', existingCamp.community_id)
          .single();

        if (community) {
          await supabaseAdmin
            .from('communities')
            .update({
              active_campaigns: (community.active_campaigns || 0) + 1,
            })
            .eq('id', existingCamp.community_id);
        }
      } catch (cErr) {
        console.error('Error updating community active_campaigns:', cErr);
      }
    }

    const resData = {
      ...(data as any),
      ...(hasVideoUpdate && (data as any).video_url === undefined ? { video_url: nextVideoUrl } : {}),
    };

    return NextResponse.json({
      success: true,
      data: resData,
      ...(strippedColumns.includes('video_url') ? { videoColumnMissing: true } : {}),
    });
  } catch (err: any) {
    console.error('Error in PATCH /api/campaigns:', err);
    return NextResponse.json({ success: false, error: err?.message || 'Failed to update campaign' }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ success: false, error: 'Campaign ID is required' }, { status: 400 });
    }

    // 1. Delete associated child donations first to satisfy foreign key constraint
    const { error: donErr } = await supabaseAdmin
      .from('donations')
      .delete()
      .eq('campaign_id', id);

    if (donErr) {
      console.warn('Notice deleting child donations:', donErr.message);
    }

    // 2. Delete pending verifications if any
    const { error: verErr } = await supabaseAdmin
      .from('pending_verifications')
      .delete()
      .eq('campaign_id', id);

    if (verErr) {
      console.warn('Notice deleting child verifications:', verErr.message);
    }

    // 3. Delete the campaign
    const { error } = await supabaseAdmin
      .from('campaigns')
      .delete()
      .eq('id', id);

    if (error) {
      console.error('Supabase error deleting campaign:', error);
      return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (err: any) {
    console.error('Error in DELETE /api/campaigns:', err);
    return NextResponse.json({ success: false, error: err?.message || 'Failed to delete campaign' }, { status: 500 });
  }
}
