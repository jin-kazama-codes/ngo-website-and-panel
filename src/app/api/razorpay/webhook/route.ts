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
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { getBillingMonthKey } from '@/lib/monthlyPaymentUtils';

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
      // Handle one-time Razorpay monthly payment captures so records are never lost
      // even if the mobile app is backgrounded/killed during UPI app switch.
      if (
        (eventName === 'payment.captured' || eventName === 'order.paid') &&
        payEntity?.id
      ) {
        const notes = (payEntity.notes || {}) as Record<string, any>;
        const paymentType = String(notes.paymentType || '').trim();
        if (paymentType === 'member_monthly' || paymentType === 'female_monthly') {
          const rzpPaymentId = String(payEntity.id).trim();
          const { data: existing } = await supabaseAdmin
            .from('monthly_payments')
            .select('id')
            .eq('razorpay_payment_id', rzpPaymentId)
            .limit(1)
            .maybeSingle();

          if (!existing) {
            const paidAmountINR = Math.round(Number(payEntity.amount || 0)) / 100;
            const memberType =
              notes.memberType === 'secondary' || paymentType === 'female_monthly'
                ? 'secondary'
                : 'primary';
            const donorName = String(notes.donorName || 'MFCT Member').trim();
            const femaleMemberId = notes.femaleMemberId ? String(notes.femaleMemberId).trim() : null;
            const femaleMemberName = notes.femaleMemberName ? String(notes.femaleMemberName).trim() : null;
            const userId = notes.userId ? String(notes.userId).trim() : null;
            const paidAtIso = epochSecondsToIso(payEntity.created_at) || new Date().toISOString();
            const billingMonth = String(notes.billingMonth || getBillingMonthKey(new Date(paidAtIso))).trim();

            let resolvedAvatar: string | null = null;
            if (memberType === 'secondary' && femaleMemberId) {
              const { data: fRow } = await supabaseAdmin
                .from('female_members')
                .select('photo_url')
                .eq('id', femaleMemberId)
                .maybeSingle();
              if (fRow?.photo_url) resolvedAvatar = fRow.photo_url;
            }
            if (!resolvedAvatar && userId) {
              const { data: uRow } = await supabaseAdmin
                .from('users')
                .select('avatar')
                .eq('id', userId)
                .maybeSingle();
              if (uRow?.avatar) resolvedAvatar = uRow.avatar;
            }

            await supabaseAdmin.from('monthly_payments').insert({
              id: `mp_${Date.now()}_${Math.floor(100 + Math.random() * 900)}`,
              transaction_id: rzpPaymentId,
              receipt_number: `MP-${Date.now().toString().slice(-6)}`,
              user_id: userId || null,
              donor_id: userId || null,
              donor_name: donorName,
              donor_role: String(notes.donorRole || 'member'),
              donor_avatar: resolvedAvatar,
              member_type: memberType,
              payment_type: paymentType,
              female_member_id: femaleMemberId,
              female_member_name: femaleMemberName,
              amount_inr: paidAmountINR,
              billing_month: billingMonth,
              payment_method: 'Razorpay',
              razorpay_payment_id: rzpPaymentId,
              campaign_title:
                memberType === 'secondary'
                  ? `Monthly Fee - ${femaleMemberName || 'Secondary Member'}`
                  : `Monthly Fee - Primary (${donorName})`,
              community_name: String(notes.communityName || 'Mohammad Faeem Charitable Trust (MFCT)'),
              district: notes.district ? String(notes.district) : null,
              status: 'verified',
              date: new Date(paidAtIso).toLocaleDateString('en-IN', {
                day: '2-digit',
                month: 'short',
                year: 'numeric',
              }),
              created_at: paidAtIso,
              updated_at: paidAtIso,
            });
          }
          return NextResponse.json({ success: true, event: eventName, paymentId: rzpPaymentId });
        }
      }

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

