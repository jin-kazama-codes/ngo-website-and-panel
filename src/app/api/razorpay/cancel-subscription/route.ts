import {
  cancelRazorpaySubscription,
  corsJson,
  corsOptions,
  getRazorpayPlanConfig,
  RazorpaySubscriptionTarget,
} from '@/lib/razorpay';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { resolveSubscriptionOwner, syncAutopayState } from '@/lib/autopayServer';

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
    let subscriptionId = String(body.subscriptionId || body.razorpaySubscriptionId || '').trim();
    const cancelAtCycleEnd = Boolean(body.cancelAtCycleEnd);

    if (!subscriptionId) {
      try {
        if (targetType === 'female' && femaleMemberId) {
          const { data } = await supabaseAdmin
            .from('member_female_family')
            .select('razorpay_subscription_id')
            .eq('id', femaleMemberId)
            .maybeSingle();
          subscriptionId = String(data?.razorpay_subscription_id || '').trim();
        } else if (userId) {
          const { data } = await supabaseAdmin
            .from('users')
            .select('razorpay_subscription_id')
            .eq('id', userId)
            .maybeSingle();
          subscriptionId = String(data?.razorpay_subscription_id || '').trim();
        }
      } catch {}
    }

    const resolvedOwner = subscriptionId ? await resolveSubscriptionOwner(subscriptionId) : null;
    const ownerUserId = userId || resolvedOwner?.userId || '';
    const ownerFemaleId = femaleMemberId || resolvedOwner?.femaleMemberId || null;

    if (subscriptionId) {
      await cancelRazorpaySubscription(subscriptionId, cancelAtCycleEnd);
      const { planId, amountINR } = getRazorpayPlanConfig(targetType);
      if (ownerUserId) {
        await syncAutopayState({
          targetType,
          userId: ownerUserId,
          femaleMemberId: ownerFemaleId,
          subscriptionId,
          planId,
          autopayStatus: 'cancelled',
          monthlyPayment: 'no',
          amountINR,
          nextChargeAt: null,
        });
      }
    } else if (ownerUserId) {
      // No Razorpay subscription ID on file; still disable monthly_payment cleanly
      if (targetType === 'female' && ownerFemaleId) {
        await supabaseAdmin
          .from('member_female_family')
          .update({ monthly_payment: 'no', updated_at: new Date().toISOString() })
          .eq('id', ownerFemaleId);
      } else {
        await supabaseAdmin
          .from('users')
          .update({ monthly_payment: 'no' })
          .eq('id', ownerUserId);
      }
    }

    return corsJson({
      success: true,
      data: {
        cancelled: true,
        subscriptionId: subscriptionId || null,
        autopayStatus: 'cancelled',
      },
    });
  } catch (err: any) {
    const msg = err?.message || 'Failed to cancel Razorpay subscription.';
    console.error('POST /api/razorpay/cancel-subscription error:', msg);
    return corsJson({ success: false, error: msg }, { status: 400 });
  }
}
