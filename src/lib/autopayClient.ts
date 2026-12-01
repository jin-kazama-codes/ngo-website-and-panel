import { FemaleFamilyMember, User } from '../types';
import {
  cancelWebRazorpaySubscription,
  isAutopayActiveStatus,
  openWebRazorpaySubscriptionCheckout,
  VerifiedWebRazorpaySubscription,
} from './razorpayClient';
import { updateUser } from '../services/userService';
import { updateFemaleFamilyMember } from '../services/memberService';

function emitUserAutopayUpdate(
  userId: string,
  patch: Partial<User>
): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent('mfct:user-updated', {
      detail: { id: userId, ...patch },
    })
  );
  window.dispatchEvent(new CustomEvent('mfct:donations-updated'));
}

export async function enablePrimaryMonthlyAutopay(params: {
  user: User;
  deferDays?: number;
}): Promise<VerifiedWebRazorpaySubscription> {
  const { user, deferDays = 0 } = params;
  const verified = await openWebRazorpaySubscriptionCheckout({
    targetType: 'primary',
    userId: user.id,
    deferDays,
    description: 'MFCT Primary Member Monthly AutoPay (₹100/month)',
    notes: {
      memberName: user.name || '',
      membershipId: user.membershipId || '',
    },
    prefill: {
      name: user.name || '',
      email: user.email || '',
      contact: user.phone || '',
    },
  });

  emitUserAutopayUpdate(user.id, {
    monthlyPayment: 'yes',
    monthly_payment: 'yes',
    razorpaySubscriptionId: verified.subscriptionId,
    razorpay_subscription_id: verified.subscriptionId,
    razorpayPlanId: verified.planId,
    razorpay_plan_id: verified.planId,
    autopayStatus: verified.subscriptionStatus,
    autopay_status: verified.subscriptionStatus,
    autopayNextChargeAt: verified.nextChargeAt || undefined,
    autopay_next_charge_at: verified.nextChargeAt || undefined,
  });

  return verified;
}

export async function disablePrimaryMonthlyAutopay(params: {
  user: User;
}): Promise<void> {
  const { user } = params;
  const subId = (user.razorpaySubscriptionId ?? user.razorpay_subscription_id ?? '').trim();
  const hasActiveSub = isAutopayActiveStatus(user.autopayStatus ?? user.autopay_status) || Boolean(subId);

  if (hasActiveSub) {
    await cancelWebRazorpaySubscription({
      targetType: 'primary',
      userId: user.id,
      subscriptionId: subId || undefined,
    });
  } else {
    await updateUser(user.id, {
      monthlyPayment: 'no',
      monthly_payment: 'no',
    });
  }

  emitUserAutopayUpdate(user.id, {
    monthlyPayment: 'no',
    monthly_payment: 'no',
    autopayStatus: hasActiveSub ? 'cancelled' : (user.autopayStatus ?? user.autopay_status),
    autopay_status: hasActiveSub ? 'cancelled' : (user.autopay_status ?? user.autopayStatus),
    autopayNextChargeAt: undefined,
    autopay_next_charge_at: undefined,
  });
}

export async function enableFemaleMonthlyAutopay(params: {
  user: User;
  member: FemaleFamilyMember;
  deferDays?: number;
}): Promise<VerifiedWebRazorpaySubscription> {
  const { user, member, deferDays = 0 } = params;
  const verified = await openWebRazorpaySubscriptionCheckout({
    targetType: 'female',
    userId: user.id,
    femaleMemberId: member.id,
    deferDays,
    description: `MFCT Family Member AutoPay (${member.name}) - ₹50/month`,
    notes: {
      femaleMemberId: member.id,
      femaleMemberName: member.name,
      relation: member.relation,
      parentUserId: user.id,
    },
    prefill: {
      name: user.name || member.name || '',
      email: user.email || '',
      contact: member.phone || user.phone || '',
    },
  });

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('mfct:female-members-updated'));
    window.dispatchEvent(new CustomEvent('mfct:donations-updated'));
  }

  return verified;
}

export async function disableFemaleMonthlyAutopay(params: {
  userId: string;
  member: FemaleFamilyMember;
}): Promise<void> {
  const { userId, member } = params;
  const subId = (member.razorpay_subscription_id || '').trim();
  const hasActiveSub = isAutopayActiveStatus(member.autopay_status) || Boolean(subId);

  if (hasActiveSub) {
    await cancelWebRazorpaySubscription({
      targetType: 'female',
      userId: member.user_id || userId,
      femaleMemberId: member.id,
      subscriptionId: subId || undefined,
    });
  } else {
    await updateFemaleFamilyMember(member.id, { monthly_payment: 'no' });
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('mfct:female-members-updated'));
    window.dispatchEvent(new CustomEvent('mfct:donations-updated'));
  }
}

