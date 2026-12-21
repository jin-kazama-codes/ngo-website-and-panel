import { Donation, DonationCategory, MonthlyPaymentBreakdownItem, UserRole } from '../types';
import { getDonationTimestamp, sortDonationsByLatest } from './donationService';

export interface MonthlyPaymentRecord extends Donation {
  userId?: string;
  user_id?: string;
  memberType?: 'primary' | 'secondary';
  member_type?: 'primary' | 'secondary';
  razorpaySubscriptionId?: string;
  razorpay_subscription_id?: string;
  razorpayPaymentId?: string;
  razorpay_payment_id?: string;
  created_at?: string;
  updated_at?: string;
}

function parseMonthlyBreakdown(val: unknown): MonthlyPaymentBreakdownItem[] | undefined {
  if (!val) return undefined;
  let arr: unknown = val;
  if (typeof val === 'string') {
    try {
      arr = JSON.parse(val);
    } catch {
      return undefined;
    }
  }
  if (!Array.isArray(arr)) return undefined;
  return arr.length > 0 ? (arr as MonthlyPaymentBreakdownItem[]) : undefined;
}

export function mapMonthlyPaymentRow(row: Record<string, unknown>): MonthlyPaymentRecord {
  const breakdownArray = parseMonthlyBreakdown(row.monthlyBreakdown ?? row.monthly_breakdown);
  const rawPaymentType = ((row.paymentType || row.payment_type || 'member_monthly') as string).trim();
  const rawFemaleId = (row.femaleMemberId || row.female_member_id) as string | undefined;
  const rawMemberType = ((row.memberType || row.member_type || '') as string).trim();
  const memberType: 'primary' | 'secondary' =
    rawMemberType === 'secondary' || rawMemberType === 'primary'
      ? rawMemberType
      : rawPaymentType === 'female_monthly' || Boolean(rawFemaleId)
        ? 'secondary'
        : 'primary';

  const resolvedUserId = (row.userId || row.user_id || row.donorId || row.donor_id || 'anonymous') as string;

  return {
    id: (row.id as string) || `mp_${Date.now()}`,
    transactionId: (row.transactionId || row.transaction_id) as string,
    utrNumber: (row.utrNumber || row.utr_number) as string,
    donorName: (row.donorName || row.donor_name || 'MFCT Member') as string,
    donorId: resolvedUserId,
    userId: resolvedUserId,
    user_id: resolvedUserId,
    donorRole: (row.donorRole || row.donor_role || 'member') as UserRole,
    donorAvatar: (row.donorAvatar || row.donor_avatar) as string | undefined,
    campaignId: 'general',
    campaignTitle:
      (row.campaignTitle ||
        row.campaign_title ||
        (memberType === 'secondary' ? 'Monthly Fee - Secondary Member' : 'Monthly Fee - Primary Member')) as string,
    communityName: (row.communityName || row.community_name || 'Mohammad Faeem Charitable Trust (MFCT)') as string,
    amountINR: Number(row.amountINR ?? row.amount_inr ?? 0),
    category: (row.category as DonationCategory) || 'General',
    isOutsideCommunity: false,
    paymentMethod: ((row.paymentMethod || row.payment_method) as Donation['paymentMethod']) || 'UPI',
    payment_method: ((row.payment_method || row.paymentMethod) as string) || 'UPI',
    paymentScreenshotUrl: (row.paymentScreenshotUrl || row.payment_screenshot_url) as string | undefined,
    status: ((row.status as Donation['status']) || 'verified'),
    rejection_reason: (row.rejection_reason || row.rejectionReason) as string | undefined,
    date: (row.date || row.created_at || '') as string,
    created_at: row.created_at as string | undefined,
    updated_at: row.updated_at as string | undefined,
    receiptNumber: (row.receiptNumber || row.receipt_number) as string,
    district: row.district as string | undefined,
    memberType,
    member_type: memberType,
    paymentType: rawPaymentType,
    payment_type: rawPaymentType,
    femaleMemberId: rawFemaleId,
    female_member_id: rawFemaleId,
    femaleMemberName: (row.femaleMemberName || row.female_member_name) as string | undefined,
    female_member_name: (row.female_member_name || row.femaleMemberName) as string | undefined,
    billingMonth: (row.billingMonth || row.billing_month) as string | undefined,
    billing_month: (row.billing_month || row.billingMonth) as string | undefined,
    monthlyBreakdown: breakdownArray,
    monthly_breakdown: breakdownArray,
    razorpaySubscriptionId: (row.razorpaySubscriptionId || row.razorpay_subscription_id) as string | undefined,
    razorpay_subscription_id: (row.razorpay_subscription_id || row.razorpaySubscriptionId) as string | undefined,
    razorpayPaymentId: (row.razorpayPaymentId || row.razorpay_payment_id) as string | undefined,
    razorpay_payment_id: (row.razorpay_payment_id || row.razorpayPaymentId) as string | undefined,
  };
}

export async function getMonthlyPayments(options?: {
  userId?: string;
  memberType?: 'primary' | 'secondary';
  femaleMemberId?: string;
  billingMonth?: string;
  limit?: number;
}): Promise<MonthlyPaymentRecord[]> {
  try {
    const params = new URLSearchParams();
    if (options?.userId) params.append('userId', options.userId);
    if (options?.memberType) params.append('memberType', options.memberType);
    if (options?.femaleMemberId) params.append('femaleMemberId', options.femaleMemberId);
    if (options?.billingMonth) params.append('billingMonth', options.billingMonth);
    if (options?.limit) params.append('limit', String(options.limit));

    const res = await fetch(`/api/monthly-payments?${params.toString()}`);
    if (!res.ok) throw new Error(`HTTP error ${res.status}`);
    const json = await res.json();
    const mapped = (json.data || []).map(mapMonthlyPaymentRow);
    return sortDonationsByLatest(mapped) as MonthlyPaymentRecord[];
  } catch (err) {
    console.warn('getMonthlyPayments warning:', err);
    return [];
  }
}

export async function createMonthlyPayment(
  payload: Partial<MonthlyPaymentRecord> & { amountINR: number }
): Promise<MonthlyPaymentRecord> {
  const res = await fetch('/api/monthly-payments', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || `HTTP error ${res.status}`);
  return mapMonthlyPaymentRow(json.data);
}

export async function updateMonthlyPaymentStatus(
  id: string,
  status: Donation['status'],
  rejectionReason?: string
): Promise<void> {
  const res = await fetch('/api/monthly-payments', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id, status, rejectionReason, rejection_reason: rejectionReason }),
  });
  if (!res.ok) throw new Error(`HTTP error ${res.status}`);
}

export { getDonationTimestamp };
