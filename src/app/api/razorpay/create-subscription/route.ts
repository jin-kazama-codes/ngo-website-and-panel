import {
  corsJson,
  corsOptions,
  createRazorpaySubscription,
  fetchRazorpaySubscription,
  getRazorpayConfig,
  getRazorpayPlanConfig,
  RazorpaySubscriptionTarget,
} from '@/lib/razorpay';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { syncAutopayState } from '@/lib/autopayServer';

export const dynamic = 'force-dynamic';

export async function OPTIONS() {
  return corsOptions();
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const rawTargetType = String(body.targetType || body.target_type || 'primary').trim();
    const targetType: RazorpaySubscriptionTarget =
      rawTargetType === 'female' ? 'female' : 'primary';

    const userId = String(body.userId || body.user_id || '').trim();
    const femaleMemberId = String(body.femaleMemberId || body.female_member_id || '').trim() || null;
    const deferDays = Number(body.deferDays ?? 0);

    if (!userId) {
      return corsJson(
        { success: false, error: 'userId is required to start AutoPay.' },
        { status: 400 }
      );
    }

    if (targetType === 'female' && !femaleMemberId) {
      return corsJson(
        { success: false, error: 'femaleMemberId is required for female member AutoPay.' },
        { status: 400 }
      );
    }

    // Check if an active or reusable created subscription already exists
    let existingSubId = '';
    try {
      if (targetType === 'female' && femaleMemberId) {
        const { data } = await supabaseAdmin
          .from('member_female_family')
          .select('razorpay_subscription_id, autopay_status')
          .eq('id', femaleMemberId)
          .maybeSingle();
        existingSubId = String(data?.razorpay_subscription_id || '').trim();
      } else {
        const { data } = await supabaseAdmin
          .from('users')
          .select('razorpay_subscription_id, autopay_status')
          .eq('id', userId)
          .maybeSingle();
        existingSubId = String(data?.razorpay_subscription_id || '').trim();
      }
    } catch {
      // Columns may not exist yet before migration
    }

    if (existingSubId) {
      try {
        const remote = await fetchRazorpaySubscription(existingSubId);
        const remoteStatus = String(remote.status || '').toLowerCase();
        if (remoteStatus === 'authenticated' || remoteStatus === 'active') {
          return corsJson(
            {
              success: false,
              error: 'AutoPay is already active for this member.',
            },
            { status: 409 }
          );
        }
        if (remoteStatus === 'created' && Number(deferDays || 0) <= 0) {
          const { keyId } = getRazorpayConfig();
          const { planId, amountINR } = getRazorpayPlanConfig(targetType);
          return corsJson({
            success: true,
            data: {
              subscriptionId: String(remote.id),
              planId: String(remote.plan_id || planId),
              targetType,
              amountINR,
              status: remoteStatus,
              shortUrl: String(remote.short_url || ''),
              nextChargeAt: null,
              keyId,
            },
          });
        }
      } catch {
        // Stale or different-mode subscription ID; proceed to create a fresh one
      }
    }

    const startAtEpoch =
      Number.isFinite(deferDays) && deferDays > 0
        ? Math.floor(Date.now() / 1000) + Math.round(deferDays) * 24 * 60 * 60
        : undefined;

    const notes: Record<string, string> = {
      userId,
      targetType,
      ...(femaleMemberId ? { femaleMemberId } : {}),
      ...(body.notes && typeof body.notes === 'object' ? body.notes : {}),
    };

    const sub = await createRazorpaySubscription({
      targetType,
      startAtEpoch,
      notes,
    });

    await syncAutopayState({
      targetType,
      userId,
      femaleMemberId,
      subscriptionId: sub.subscriptionId,
      planId: sub.planId,
      autopayStatus: sub.status,
      amountINR: sub.amountINR,
      nextChargeAt: sub.nextChargeAt,
      shortUrl: sub.shortUrl,
    });

    return corsJson({
      success: true,
      data: sub,
    });
  } catch (err: any) {
    const msg = err?.message || 'Failed to create Razorpay subscription.';
    const status = msg.includes('not configured') || msg.includes('missing on the server') ? 500 : 400;
    console.error('POST /api/razorpay/create-subscription error:', msg);
    return corsJson({ success: false, error: msg }, { status });
  }
}

