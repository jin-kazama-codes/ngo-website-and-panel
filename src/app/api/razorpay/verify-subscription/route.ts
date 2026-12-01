import {
  corsJson,
  corsOptions,
  RazorpaySubscriptionTarget,
  verifyAndInspectRazorpaySubscription,
} from '@/lib/razorpay';
import {
  recordAutopayMonthlyDonation,
  resolveSubscriptionOwner,
  syncAutopayState,
} from '@/lib/autopayServer';

export const dynamic = 'force-dynamic';

export async function OPTIONS() {
  return corsOptions();
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const paymentId = String(body.razorpay_payment_id || body.paymentId || '').trim();
    const subscriptionId = String(body.razorpay_subscription_id || body.subscriptionId || '').trim();
    const signature = String(body.razorpay_signature || body.signature || '').trim();

    const rawTarget = String(body.targetType || body.target_type || '').trim();
    let targetType: RazorpaySubscriptionTarget =
      rawTarget === 'female' ? 'female' : 'primary';
    let userId = String(body.userId || body.user_id || '').trim();
    let femaleMemberId = String(body.femaleMemberId || body.female_member_id || '').trim() || null;

    if (!userId && subscriptionId) {
      const resolved = await resolveSubscriptionOwner(subscriptionId);
      if (resolved) {
        targetType = resolved.targetType;
        userId = resolved.userId;
        femaleMemberId = resolved.femaleMemberId;
      }
    }

    const verified = await verifyAndInspectRazorpaySubscription({
      paymentId,
      subscriptionId,
      signature,
      expectedTargetType: rawTarget === 'female' ? 'female' : rawTarget === 'primary' ? 'primary' : undefined,
    });

    if (verified.planId && !rawTarget) {
      targetType = verified.amountINR === 50 ? 'female' : 'primary';
    }

    if (userId) {
      await syncAutopayState({
        targetType,
        userId,
        femaleMemberId,
        subscriptionId: verified.subscriptionId,
        planId: verified.planId,
        autopayStatus: verified.subscriptionStatus || 'active',
        monthlyPayment: 'yes',
        amountINR: verified.amountINR,
        nextChargeAt: verified.nextChargeAt,
        lastPaymentId: verified.paymentId,
        paymentMethod: verified.paymentMethodLabel,
      });

      // Record this initial charge as a verified monthly donation ONLY if full plan amount was charged
      // (When start_at is deferred to next month, Razorpay only performs a small refundable token auth)
      if (verified.paidAmountINR >= verified.amountINR) {
        await recordAutopayMonthlyDonation({
          targetType,
          userId,
          femaleMemberId,
          subscriptionId: verified.subscriptionId,
          paymentId: verified.paymentId,
          amountINR: verified.amountINR,
          paymentMethodLabel: verified.paymentMethodLabel,
        });
      }
    }

    return corsJson({
      success: true,
      data: verified,
    });
  } catch (err: any) {
    const msg = err?.message || 'Razorpay subscription verification failed.';
    const status = msg.includes('not configured') || msg.includes('missing on the server') ? 500 : 400;
    console.error('POST /api/razorpay/verify-subscription error:', msg);
    return corsJson({ success: false, error: msg }, { status });
  }
}

