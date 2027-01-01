import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { corsJson, corsOptions } from '@/lib/razorpay';
import { getBillingMonthKey } from '@/lib/monthlyPaymentUtils';

export const dynamic = 'force-dynamic';

export async function OPTIONS() {
  return corsOptions();
}

function extractMissingColumn(error: any): string | null {
  if (!error) return null;
  const msg = [error.message, error.details, error.hint].filter(Boolean).join(' ');
  const postgrestMatch = msg.match(/Could not find the '([^']+)' column/i);
  if (postgrestMatch?.[1]) return postgrestMatch[1];
  const schemaMatch = msg.match(/Could not find the column '([^']+)'/i);
  if (schemaMatch?.[1]) return schemaMatch[1];
  const relMatch = msg.match(/column "([^"]+)" of relation/i);
  if (relMatch?.[1]) return relMatch[1];
  const colMatch = msg.match(/column "([^"]+)" does not exist/i);
  if (colMatch?.[1]) return colMatch[1];
  return null;
}

function resolveMemberType(paymentType: string, femaleMemberId?: string | null): 'primary' | 'secondary' {
  if (paymentType === 'female_monthly' || (femaleMemberId && !paymentType.includes('member'))) return 'secondary';
  return 'primary';
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const userId = searchParams.get('userId') || searchParams.get('donorId');
  const memberType = searchParams.get('memberType'); // 'primary' | 'secondary'
  const femaleMemberId = searchParams.get('femaleMemberId');
  const billingMonth = searchParams.get('billingMonth');
  const limitStr = searchParams.get('limit');
  const limit = limitStr ? parseInt(limitStr, 10) : userId ? 200 : 200;

  try {
    let query = supabaseAdmin
      .from('monthly_payments')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit);

    if (userId) {
      query = query.or(`user_id.eq.${userId},donor_id.eq.${userId}`);
    }
    if (memberType && (memberType === 'primary' || memberType === 'secondary')) {
      query = query.eq('member_type', memberType);
    }
    if (femaleMemberId) {
      query = query.eq('female_member_id', femaleMemberId);
    }
    if (billingMonth) {
      query = query.eq('billing_month', billingMonth);
    }

    const { data, error } = await query;
    if (error) {
      // Gracefully return empty if table hasn't been created yet
      if (error.message?.includes('does not exist') || error.message?.includes('schema cache')) {
        return NextResponse.json({ success: true, data: [], tableMissing: true });
      }
      throw error;
    }

    let results = data ?? [];

    // Enrich with donor avatars/names if missing
    try {
      const userIds = [
        ...new Set(
          results
            .map((r: any) => r.user_id || r.donor_id)
            .filter((id: string) => id && id !== 'anonymous' && !id.startsWith('anon_'))
        ),
      ];
      if (userIds.length > 0) {
        const { data: usersData } = await supabaseAdmin
          .from('users')
          .select('id, avatar, name')
          .in('id', userIds);

        if (usersData && usersData.length > 0) {
          const userMap = new Map(usersData.map((u: any) => [u.id, u]));
          results = results.map((r: any) => {
            const u = userMap.get(r.user_id || r.donor_id);
            return {
              ...r,
              donor_avatar: r.donor_avatar || u?.avatar || null,
              donor_name: r.donor_name || u?.name || 'MFCT Member',
            };
          });
        }
      }
    } catch (uErr) {
      console.warn('Could not join users for monthly_payments:', uErr);
    }

    return NextResponse.json({ success: true, data: results });
  } catch (err: any) {
    console.error('Error in GET /api/monthly-payments:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to fetch monthly payments', data: [] },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const donorName = String(body.donorName || body.donor_name || 'MFCT Member').trim();
    const amountINR = Number(body.amountINR ?? body.amount_inr);
    const utrNumber = String(body.utrNumber || body.utr_number || '').trim();

    if (!Number.isFinite(amountINR) || amountINR <= 0) {
      return corsJson(
        { success: false, error: 'A valid monthly payment amount is required.' },
        { status: 400 }
      );
    }

    const rawUserId = String(body.userId || body.user_id || body.donorId || body.donor_id || '').trim();
    const userId = !rawUserId || rawUserId === 'anonymous' ? null : rawUserId;
    const rawFemaleMemberId = body.femaleMemberId || body.female_member_id || null;
    const rawFemaleMemberName = body.femaleMemberName || body.female_member_name || null;

    const rawPaymentType = String(body.paymentType || body.payment_type || '').trim();
    const paymentType =
      rawPaymentType === 'female_monthly' || rawPaymentType === 'member_monthly'
        ? rawPaymentType
        : rawFemaleMemberId
          ? 'female_monthly'
          : 'member_monthly';

    const rawMemberType = String(body.memberType || body.member_type || '').trim();
    const memberType =
      rawMemberType === 'primary' || rawMemberType === 'secondary'
        ? rawMemberType
        : resolveMemberType(paymentType, rawFemaleMemberId);

    const now = new Date();
    const nowIso = now.toISOString();
    const billingMonth = String(body.billingMonth || body.billing_month || getBillingMonthKey(now)).trim();

    const razorpayPaymentId = String(body.razorpayPaymentId || body.razorpay_payment_id || '').trim();

    // Idempotency check by UTR / Razorpay payment ID
    if (utrNumber) {
      const { data: existing } = await supabaseAdmin
        .from('monthly_payments')
        .select('*')
        .eq('utr_number', utrNumber)
        .limit(1)
        .maybeSingle();

      if (existing) {
        return corsJson({ success: true, data: existing, duplicate: true });
      }
    }
    if (razorpayPaymentId) {
      const { data: existingRzp } = await supabaseAdmin
        .from('monthly_payments')
        .select('*')
        .eq('razorpay_payment_id', razorpayPaymentId)
        .limit(1)
        .maybeSingle();

      if (existingRzp) {
        return corsJson({ success: true, data: existingRzp, duplicate: true });
      }
    }

    let resolvedAvatar: string | null = body.donorAvatar || body.donor_avatar || null;
    if (!resolvedAvatar && memberType === 'secondary' && rawFemaleMemberId) {
      try {
        const { data: fRow } = await supabaseAdmin
          .from('female_members')
          .select('photo_url')
          .eq('id', rawFemaleMemberId)
          .maybeSingle();
        if (fRow?.photo_url) resolvedAvatar = fRow.photo_url;
      } catch {
        // ignore lookup error
      }
    }
    if (!resolvedAvatar && userId) {
      try {
        const { data: uRow } = await supabaseAdmin
          .from('users')
          .select('avatar')
          .eq('id', userId)
          .maybeSingle();
        if (uRow?.avatar) resolvedAvatar = uRow.avatar;
      } catch {
        // ignore lookup error
      }
    }

    const newRecord: Record<string, any> = {
      id: body.id || `mp_${Date.now()}_${Math.floor(100 + Math.random() * 900)}`,
      transaction_id: body.transactionId || body.transaction_id || `TXN${Date.now()}`,
      utr_number: utrNumber || null,
      receipt_number: body.receiptNumber || body.receipt_number || `MP-${Date.now().toString().slice(-6)}`,
      user_id: userId,
      donor_id: userId,
      donor_name: donorName,
      donor_role: body.donorRole || body.donor_role || 'member',
      donor_avatar: resolvedAvatar,
      member_type: memberType,
      payment_type: paymentType,
      female_member_id: rawFemaleMemberId,
      female_member_name: rawFemaleMemberName,
      amount_inr: amountINR,
      billing_month: billingMonth,
      monthly_breakdown: body.monthlyBreakdown || body.monthly_breakdown || null,
      payment_method: body.paymentMethod || body.payment_method || 'UPI',
      payment_screenshot_url: body.paymentScreenshotUrl || body.payment_screenshot_url || null,
      razorpay_subscription_id: body.razorpaySubscriptionId || body.razorpay_subscription_id || null,
      razorpay_payment_id: body.razorpayPaymentId || body.razorpay_payment_id || null,
      campaign_title:
        body.campaignTitle ||
        body.campaign_title ||
        (memberType === 'secondary'
          ? `Monthly Fee - ${rawFemaleMemberName || 'Female Family Member'}`
          : `Monthly Fee - Primary (${donorName})`),
      community_name: body.communityName || body.community_name || 'Mohammad Faeem Charitable Trust (MFCT)',
      district: body.district || null,
      status: body.status || 'pending_verification',
      date: body.date || now.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }),
      created_at: nowIso,
      updated_at: nowIso,
    };

    let data: any = null;
    let error: any = null;

    for (let attempt = 0; attempt < 8; attempt++) {
      const res = await supabaseAdmin.from('monthly_payments').insert(newRecord).select().single();
      if (!res.error) {
        data = res.data;
        error = null;
        break;
      }
      error = res.error;
      const missingCol = extractMissingColumn(error);
      if (missingCol && missingCol in newRecord) {
        delete newRecord[missingCol];
        continue;
      }
      if (
        newRecord.monthly_breakdown &&
        typeof newRecord.monthly_breakdown !== 'string' &&
        error.message?.toLowerCase().includes('monthly_breakdown')
      ) {
        newRecord.monthly_breakdown = JSON.stringify(newRecord.monthly_breakdown);
        continue;
      }
      break;
    }

    if (error) {
      console.error('Failed to insert monthly_payment:', error);
      return corsJson({ success: false, error: error.message }, { status: 500 });
    }

    return corsJson({ success: true, data: data || newRecord });
  } catch (err: any) {
    console.error('Error in POST /api/monthly-payments:', err);
    return corsJson(
      { success: false, error: err?.message || 'Failed to save monthly payment' },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const body = await request.json();
    const { id } = body;
    if (!id) {
      return NextResponse.json({ success: false, error: 'Missing monthly payment id' }, { status: 400 });
    }

    const updatePayload: Record<string, any> = {
      updated_at: new Date().toISOString(),
    };
    if (body.status !== undefined) updatePayload.status = body.status;
    if (body.rejectionReason !== undefined || body.rejection_reason !== undefined) {
      updatePayload.rejection_reason = body.rejectionReason ?? body.rejection_reason ?? null;
    }
    if (body.utrNumber !== undefined || body.utr_number !== undefined) {
      updatePayload.utr_number = body.utrNumber ?? body.utr_number;
    }

    const { data: prev } = await supabaseAdmin
      .from('monthly_payments')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    const { data, error } = await supabaseAdmin
      .from('monthly_payments')
      .update(updatePayload)
      .eq('id', id)
      .select()
      .single();

    if (error) {
      console.error('Error updating monthly_payment:', error);
      return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }

    // Sync verified status snapshot onto users / member_female_family
    if (body.status === 'verified' && prev && prev.status !== 'verified') {
      try {
        const paidAt = prev.created_at || new Date().toISOString();
        const userId = prev.user_id || prev.donor_id;
        let breakdown: any[] = [];
        if (Array.isArray(prev.monthly_breakdown)) {
          breakdown = prev.monthly_breakdown;
        } else if (typeof prev.monthly_breakdown === 'string') {
          try {
            const parsed = JSON.parse(prev.monthly_breakdown);
            if (Array.isArray(parsed)) breakdown = parsed;
          } catch {}
        }

        const primaryItem = breakdown.find((b) => b?.targetType === 'primary');
        if (
          userId &&
          (primaryItem || prev.member_type === 'primary' || prev.payment_type === 'member_monthly')
        ) {
          await supabaseAdmin
            .from('users')
            .update({
              monthly_payment: 'yes',
              monthly_payment_date: paidAt,
              monthly_payment_amount: Number(primaryItem?.amountINR || prev.amount_inr || 100),
            })
            .eq('id', userId);
        }

        const femaleItems = breakdown.filter((b) => b?.targetType === 'female' && b?.targetId);
        if (femaleItems.length > 0) {
          for (const item of femaleItems) {
            await supabaseAdmin
              .from('member_female_family')
              .update({
                monthly_payment: 'yes',
                monthly_payment_date: paidAt,
                monthly_payment_amount: Number(item.amountINR || 50),
                last_monthly_utr: prev.utr_number || '',
              })
              .eq('id', item.targetId);
          }
        } else if (prev.female_member_id) {
          const ids = String(prev.female_member_id).split(',').map((s) => s.trim()).filter(Boolean);
          const perAmt = ids.length > 0 ? Math.round(Number(prev.amount_inr || 0) / ids.length) : Number(prev.amount_inr || 50);
          for (const fId of ids) {
            await supabaseAdmin
              .from('member_female_family')
              .update({
                monthly_payment: 'yes',
                monthly_payment_date: paidAt,
                monthly_payment_amount: perAmt,
                last_monthly_utr: prev.utr_number || '',
              })
              .eq('id', fId);
          }
        }
      } catch (syncErr) {
        console.warn('Could not sync monthly payment snapshot:', syncErr);
      }
    }

    return NextResponse.json({ success: true, data });
  } catch (err: any) {
    console.error('Error in PATCH /api/monthly-payments:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to update monthly payment' },
      { status: 500 }
    );
  }
}
