import { NextResponse } from 'next/server';
import {
  epochSecondsToIso,
  formatRazorpayMethodLabel,
  getRazorpayPlanConfig,
  verifyRazorpayWebhookSignature,
} from '@/lib/razorpay';
import {
  recordAutopayMonthlyDonation,
  resolveSubscriptionOwner,
  syncAutopayState,
} from '@/lib/autopayServer';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    const rawBody = await request.text();
    const signature = request.headers.get('x-razorpay-signature') || '';

    const isValid = verifyRazorpayWebhookSignature(rawBody, signature);
    if (!isValid) {
      return NextResponse.json(
        { success: false, error: 'Invalid webhook signature.' },
        { status: 401 }
      );
    }

    const event = JSON.parse(rawBody || '{}');
    const eventName = String(event?.event || '').trim();
    const subEntity = event?.payload?.subscription?.entity || null;
    const payEntity = event?.payload?.payment?.entity || null;

    if (!subEntity?.id) {
      // Non-subscription event (ignore gracefully with 200 so Razorpay doesn't retry endlessly)
      return NextResponse.json({ success: true, ignored: true, event: eventName });
    }

    const subscriptionId = String(subEntity.id);
    const planId = String(subEntity.plan_id || '');
    const owner = await resolveSubscriptionOwner(subscriptionId, subEntity.notes);

    if (!owner) {
      console.warn(`Webhook ${eventName}: Could not map subscription ${subscriptionId} to a member.`);
      return NextResponse.json({ success: true, unmapped: true, subscriptionId });
    }

    const expectedFemalePlanId = getRazorpayPlanConfig('female').planId;
    const targetType =
      owner.targetType === 'female' || planId === expectedFemalePlanId ? 'female' : 'primary';
    const planAmountINR = targetType === 'female' ? 50 : 100;
    const nextChargeAt = epochSecondsToIso(
      subEntity.charge_at ?? subEntity.current_end ?? subEntity.start_at
    );
    const subStatus = String(subEntity.status || '').toLowerCase();

    if (eventName === 'subscription.authenticated' || eventName === 'subscription.activated') {
      await syncAutopayState({
        targetType,
        userId: owner.userId,
        femaleMemberId: owner.femaleMemberId,
        subscriptionId,
        planId,
        autopayStatus: subStatus || 'active',
        monthlyPayment: 'yes',
        amountINR: planAmountINR,
        nextChargeAt,
      });
    } else if (eventName === 'subscription.charged') {
      const paymentId = String(payEntity?.id || '').trim();
      const paidAmountINR = Number(payEntity?.amount || 0) / 100 || planAmountINR;
      const methodLabel = `${formatRazorpayMethodLabel(payEntity?.method)} AutoPay`;
      const paidAtIso = epochSecondsToIso(payEntity?.created_at) || new Date().toISOString();

      await syncAutopayState({
        targetType,
        userId: owner.userId,
        femaleMemberId: owner.femaleMemberId,
        subscriptionId,
        planId,
        autopayStatus: subStatus || 'active',
        monthlyPayment: 'yes',
        amountINR: planAmountINR,
        nextChargeAt,
        lastPaymentId: paymentId || undefined,
        paymentMethod: methodLabel,
      });

      if (paymentId && paidAmountINR >= planAmountINR) {
        await recordAutopayMonthlyDonation({
          targetType,
          userId: owner.userId,
          femaleMemberId: owner.femaleMemberId,
          subscriptionId,
          paymentId,
          amountINR: paidAmountINR,
          paymentMethodLabel: methodLabel,
          paidAtIso,
        });
      }
    } else if (eventName === 'subscription.halted' || eventName === 'subscription.pending') {
      await syncAutopayState({
        targetType,
        userId: owner.userId,
        femaleMemberId: owner.femaleMemberId,
        subscriptionId,
        planId,
        autopayStatus: subStatus || 'halted',
        monthlyPayment: 'yes',
        amountINR: planAmountINR,
        nextChargeAt,
      });
    } else if (eventName === 'subscription.cancelled' || eventName === 'subscription.completed') {
      await syncAutopayState({
        targetType,
        userId: owner.userId,
        femaleMemberId: owner.femaleMemberId,
        subscriptionId,
        planId,
        autopayStatus: subStatus || 'cancelled',
        monthlyPayment: 'no',
        amountINR: planAmountINR,
        nextChargeAt: null,
      });
    }

    return NextResponse.json({ success: true, event: eventName, subscriptionId });
  } catch (err: any) {
    console.error('POST /api/razorpay/webhook error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Webhook processing error.' },
      { status: 500 }
    );
  }
}

