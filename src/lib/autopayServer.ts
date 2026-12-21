import { supabaseAdmin } from './supabaseAdmin';
import { getBillingMonthKey } from './monthlyPaymentUtils';
import type { RazorpaySubscriptionTarget } from './razorpay';

function extractMissingColumnName(error: any): string | null {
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

async function resilientUpdateById(
  table: 'users' | 'member_female_family',
  id: string,
  fields: Record<string, any>
): Promise<void> {
  if (!id) return;
  const payload: Record<string, any> = { ...fields };
  for (let attempt = 0; attempt < 6; attempt++) {
    if (Object.keys(payload).length === 0) return;
    const { error } = await supabaseAdmin.from(table).update(payload).eq('id', id);
    if (!error) return;
    const missing = extractMissingColumnName(error);
    if (missing && missing in payload) {
      delete payload[missing];
      continue;
    }
    console.warn(`resilientUpdateById(${table}, ${id}) warning:`, error.message);
    return;
  }
}

export async function syncAutopayState(params: {
  targetType: RazorpaySubscriptionTarget;
  userId: string;
  femaleMemberId?: string | null;
  subscriptionId: string;
  planId: string;
  autopayStatus: string;
  monthlyPayment?: 'yes' | 'no';
  amountINR?: number;
  nextChargeAt?: string | null;
  shortUrl?: string;
  lastPaymentId?: string;
  paymentMethod?: string;
}): Promise<void> {
  const nowIso = new Date().toISOString();
  const amountINR = params.amountINR ?? (params.targetType === 'female' ? 50 : 100);

  // 1. Upsert central razorpay_subscriptions table (non-fatal if migration not yet applied)
  try {
    const subRow: Record<string, any> = {
      id: params.subscriptionId,
      plan_id: params.planId,
      target_type: params.targetType,
      user_id: params.userId,
      female_member_id: params.targetType === 'female' ? params.femaleMemberId || null : null,
      status: params.autopayStatus,
      amount_inr: amountINR,
      updated_at: nowIso,
    };
    if (params.nextChargeAt !== undefined) subRow.next_charge_at = params.nextChargeAt;
    if (params.shortUrl) subRow.short_url = params.shortUrl;
    if (params.lastPaymentId) subRow.last_payment_id = params.lastPaymentId;
    if (params.paymentMethod) subRow.payment_method = params.paymentMethod;

    const { error } = await supabaseAdmin
      .from('razorpay_subscriptions')
      .upsert(subRow, { onConflict: 'id' });
    if (error && !error.message?.includes('does not exist') && !error.message?.includes('schema cache')) {
      console.warn('razorpay_subscriptions upsert warning:', error.message);
    }
  } catch (err) {
    console.warn('razorpay_subscriptions upsert skipped:', err);
  }

  // 2. Sync onto users or member_female_family
  const entityPatch: Record<string, any> = {
    razorpay_subscription_id: params.subscriptionId,
    razorpay_plan_id: params.planId,
    autopay_status: params.autopayStatus,
  };
  if (params.monthlyPayment !== undefined) {
    entityPatch.monthly_payment = params.monthlyPayment;
  }
  if (params.nextChargeAt !== undefined) {
    entityPatch.autopay_next_charge_at = params.nextChargeAt;
  }

  if (params.targetType === 'female' && params.femaleMemberId) {
    entityPatch.updated_at = nowIso;
    await resilientUpdateById('member_female_family', params.femaleMemberId, entityPatch);
  } else if (params.userId) {
    await resilientUpdateById('users', params.userId, entityPatch);
  }
}

export async function recordAutopayMonthlyDonation(params: {
  targetType: RazorpaySubscriptionTarget;
  userId: string;
  femaleMemberId?: string | null;
  subscriptionId: string;
  paymentId: string;
  amountINR: number;
  paymentMethodLabel: string;
  paidAtIso?: string;
}): Promise<{ alreadyRecorded: boolean; donation: any | null }> {
  // Idempotency check by paymentId in monthly_payments (fallback to donations if table missing)
  const { data: existingMp, error: existingMpErr } = await supabaseAdmin
    .from('monthly_payments')
    .select('*')
    .eq('utr_number', params.paymentId)
    .limit(1)
    .maybeSingle();

  if (!existingMpErr && existingMp) {
    return { alreadyRecorded: true, donation: existingMp };
  }

  const paidAtDate = params.paidAtIso ? new Date(params.paidAtIso) : new Date();
  const validPaidDate = isNaN(paidAtDate.getTime()) ? new Date() : paidAtDate;
  const nowIso = validPaidDate.toISOString();
  const billingMonth = getBillingMonthKey(validPaidDate);

  // Fetch donor details
  const { data: userRow } = await supabaseAdmin
    .from('users')
    .select('id, name, role, district_role, avatar, district, city')
    .eq('id', params.userId)
    .maybeSingle();

  let femaleRow: any = null;
  if (params.targetType === 'female' && params.femaleMemberId) {
    const { data: fData } = await supabaseAdmin
      .from('member_female_family')
      .select('id, user_id, name, relation')
      .eq('id', params.femaleMemberId)
      .maybeSingle();
    femaleRow = fData;
  }

  const donorName = String(userRow?.name || 'MFCT Member').trim();
  const donorRole = String(userRow?.district_role || userRow?.role || 'member').trim();
  const district = userRow?.district || userRow?.city || null;

  const isFemale = params.targetType === 'female' && Boolean(params.femaleMemberId);
  const femaleName = String(femaleRow?.name || 'Female Family Member').trim();
  const femaleRelation = femaleRow?.relation ? String(femaleRow.relation).trim() : undefined;

  const monthlyBreakdown = isFemale
    ? [
        {
          targetType: 'female' as const,
          targetId: String(params.femaleMemberId),
          name: femaleName,
          relation: femaleRelation,
          amountINR: params.amountINR,
        },
      ]
    : [
        {
          targetType: 'primary' as const,
          targetId: 'primary',
          name: donorName,
          amountINR: params.amountINR,
        },
      ];

  const campaignTitle = isFemale
    ? `Monthly Fee (AutoPay) - ${femaleName}${femaleRelation ? ` (${femaleRelation})` : ''}`
    : `Monthly Fee (AutoPay) - Primary (${donorName})`;

  const newRecord: Record<string, any> = {
    id: `mp_${Date.now()}_${Math.floor(100 + Math.random() * 900)}`,
    transaction_id: params.subscriptionId,
    utr_number: params.paymentId,
    receipt_number: `MP-AUTO-${Date.now().toString().slice(-6)}`,
    user_id: userRow?.id || params.userId || null,
    donor_id: userRow?.id || params.userId || null,
    donor_name: donorName,
    donor_role: donorRole,
    donor_avatar: userRow?.avatar || null,
    member_type: isFemale ? 'secondary' : 'primary',
    payment_type: isFemale ? 'female_monthly' : 'member_monthly',
    female_member_id: isFemale ? String(params.femaleMemberId) : null,
    female_member_name: isFemale ? femaleName : null,
    amount_inr: params.amountINR,
    billing_month: billingMonth,
    monthly_breakdown: monthlyBreakdown,
    payment_method: params.paymentMethodLabel || 'Razorpay AutoPay',
    payment_screenshot_url: null,
    razorpay_subscription_id: params.subscriptionId,
    razorpay_payment_id: params.paymentId,
    campaign_title: campaignTitle,
    community_name: 'Mohammad Faeem Charitable Trust (MFCT)',
    district,
    category: 'General',
    status: 'verified',
    date: validPaidDate.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }),
    created_at: nowIso,
    updated_at: nowIso,
  };

  let inserted: any = null;
  let lastError: any = null;

  for (let attempt = 0; attempt < 8; attempt++) {
    const res = await supabaseAdmin.from('monthly_payments').insert(newRecord).select().single();
    if (!res.error) {
      inserted = res.data;
      lastError = null;
      break;
    }
    lastError = res.error;

    const missingCol = extractMissingColumnName(lastError);
    if (missingCol && missingCol in newRecord) {
      delete newRecord[missingCol];
      continue;
    }

    if (
      newRecord.monthly_breakdown &&
      typeof newRecord.monthly_breakdown !== 'string' &&
      lastError.message?.toLowerCase().includes('monthly_breakdown')
    ) {
      newRecord.monthly_breakdown = JSON.stringify(newRecord.monthly_breakdown);
      continue;
    }

    break;
  }

  if (lastError) {
    console.error('recordAutopayMonthlyDonation insert error:', lastError);
    throw new Error(lastError.message || 'Failed to record AutoPay monthly payment.');
  }

  // Sync monthly payment snapshot onto users / member_female_family
  if (isFemale && params.femaleMemberId) {
    await resilientUpdateById('member_female_family', String(params.femaleMemberId), {
      monthly_payment: 'yes',
      monthly_payment_date: nowIso,
      monthly_payment_amount: params.amountINR,
      last_monthly_utr: params.paymentId,
      updated_at: nowIso,
    });
  } else if (params.userId) {
    await resilientUpdateById('users', params.userId, {
      monthly_payment: 'yes',
      monthly_payment_date: nowIso,
      monthly_payment_amount: params.amountINR,
    });
  }

  return { alreadyRecorded: false, donation: inserted || newRecord };
}

export async function resolveSubscriptionOwner(
  subscriptionId: string,
  notes?: Record<string, any>
): Promise<{
  targetType: RazorpaySubscriptionTarget;
  userId: string;
  femaleMemberId: string | null;
} | null> {
  // 1. Check central razorpay_subscriptions table
  try {
    const { data: subRow } = await supabaseAdmin
      .from('razorpay_subscriptions')
      .select('target_type, user_id, female_member_id')
      .eq('id', subscriptionId)
      .maybeSingle();

    if (subRow?.user_id) {
      return {
        targetType: subRow.target_type === 'female' ? 'female' : 'primary',
        userId: String(subRow.user_id),
        femaleMemberId: subRow.female_member_id ? String(subRow.female_member_id) : null,
      };
    }
  } catch {}

  // 2. Fallback to Razorpay subscription notes
  const noteUserId = String(notes?.userId || notes?.user_id || '').trim();
  const noteTargetType = String(notes?.targetType || notes?.target_type || '').trim();
  const noteFemaleId = String(notes?.femaleMemberId || notes?.female_member_id || '').trim();
  if (noteUserId) {
    return {
      targetType: noteTargetType === 'female' || noteFemaleId ? 'female' : 'primary',
      userId: noteUserId,
      femaleMemberId: noteFemaleId || null,
    };
  }

  // 3. Fallback to querying users / member_female_family by razorpay_subscription_id
  try {
    const { data: femaleRow } = await supabaseAdmin
      .from('member_female_family')
      .select('id, user_id')
      .eq('razorpay_subscription_id', subscriptionId)
      .maybeSingle();
    if (femaleRow?.id && femaleRow?.user_id) {
      return {
        targetType: 'female',
        userId: String(femaleRow.user_id),
        femaleMemberId: String(femaleRow.id),
      };
    }
  } catch {}

  try {
    const { data: userRow } = await supabaseAdmin
      .from('users')
      .select('id')
      .eq('razorpay_subscription_id', subscriptionId)
      .maybeSingle();
    if (userRow?.id) {
      return {
        targetType: 'primary',
        userId: String(userRow.id),
        femaleMemberId: null,
      };
    }
  } catch {}

  return null;
}

