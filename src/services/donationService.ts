import { Donation, DonationCategory, MonthlyPaymentBreakdownItem, UserRole, WakalahInformation } from '../types';

function parseWakalahInfo(val: unknown): WakalahInformation[] | undefined {
  if (!val) return undefined;
  if (Array.isArray(val)) return val;
  if (typeof val === 'string') {
    try {
      const parsed = JSON.parse(val);
      if (Array.isArray(parsed)) return parsed;
      if (parsed && typeof parsed === 'object') return [parsed as WakalahInformation];
    } catch {
      return undefined;
    }
  }
  if (typeof val === 'object') return [val as WakalahInformation];
  return undefined;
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

export function mapDonationRow(row: Record<string, unknown>): Donation {
  const wakalahArray = parseWakalahInfo(
    row.wakalahInformation ?? row.wakalah_information
  );
  const breakdownArray = parseMonthlyBreakdown(
    row.monthlyBreakdown ?? row.monthly_breakdown
  );

  return {
    id: (row.id as string) || `don_${Date.now()}`,
    transactionId: (row.transactionId || row.transaction_id) as string,
    utrNumber: (row.utrNumber || row.utr_number) as string,
    donorName: (row.donorName || row.donor_name) as string,
    donorId: (row.donorId || row.donor_id || 'anonymous') as string,
    donorRole: (row.donorRole || row.donor_role) as UserRole,
    donorAvatar: (row.donorAvatar || row.donor_avatar || row.avatar) as string | undefined,
    campaignId: (row.campaignId || row.campaign_id || 'general') as string,
    campaignTitle: (row.campaignTitle || row.campaign_title) as string,
    communityName: (row.communityName || row.community_name) as string,
    amountINR: Number(row.amountINR ?? row.amount_inr ?? 0),
    category: (row.category as DonationCategory) || 'General',
    isOutsideCommunity: Boolean(row.isOutsideCommunity ?? row.is_outside_community ?? false),
    paymentMethod: ((row.paymentMethod || row.payment_method) as Donation['paymentMethod']) || 'UPI',
    payment_method: ((row.payment_method || row.paymentMethod) as string) || 'UPI',
    paymentScreenshotUrl: (row.paymentScreenshotUrl || row.payment_screenshot_url) as string | undefined,
    status: ((row.status as Donation['status']) || 'verified'),
    rejection_reason: (row.rejection_reason || row.rejectionReason) as string | undefined,
    date: (row.date as string) || '',
    receiptNumber: (row.receiptNumber || row.receipt_number) as string,
    district: (row.district) as string | undefined,
    wakalahInformation: wakalahArray,
    paymentType: (row.paymentType || row.payment_type) as string | undefined,
    payment_type: (row.payment_type || row.paymentType) as string | undefined,
    femaleMemberId: (row.femaleMemberId || row.female_member_id) as string | undefined,
    female_member_id: (row.female_member_id || row.femaleMemberId) as string | undefined,
    femaleMemberName: (row.femaleMemberName || row.female_member_name) as string | undefined,
    female_member_name: (row.female_member_name || row.femaleMemberName) as string | undefined,
    billingMonth: (row.billingMonth || row.billing_month) as string | undefined,
    billing_month: (row.billing_month || row.billingMonth) as string | undefined,
    monthlyBreakdown: breakdownArray,
    monthly_breakdown: breakdownArray,
  };
}

export function getDonationTimestamp(d: Donation | Record<string, unknown>): number {
  const dateStr = (d.date || (d as any).created_at) as string | undefined;
  if (dateStr) {
    const t = new Date(dateStr).getTime();
    if (!isNaN(t) && t > 0) return t;
  }
  const idStr = String(d.id || '');
  const match13 = idStr.match(/don_(\d{13})/);
  if (match13) return parseInt(match13[1], 10);
  const match10 = idStr.match(/don_(\d{10})/);
  if (match10) return parseInt(match10[1], 10) * 1000;
  return 0;
}

export function sortDonationsByLatest(donations: Donation[]): Donation[] {
  return [...donations].sort((a, b) => {
    const timeA = getDonationTimestamp(a);
    const timeB = getDonationTimestamp(b);
    return timeB - timeA;
  });
}

export async function getDonations(donorId?: string, campaignId?: string, limit?: number): Promise<Donation[]> {
  try {
    const params = new URLSearchParams();
    if (donorId) params.append('donorId', donorId);
    if (campaignId) params.append('campaignId', campaignId);
    if (limit) params.append('limit', String(limit));
    const res = await fetch(`/api/donations?${params.toString()}`, { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP error ${res.status}`);
    const json = await res.json();
    return sortDonationsByLatest((json.data || []).map(mapDonationRow));
  } catch (err) {
    console.warn('getDonations warning:', err);
    return [];
  }
}

export async function getCampaignDonations(campaignId: string): Promise<Donation[]> {
  return getDonations(undefined, campaignId);
}

export async function getRecentDonations(limit = 10): Promise<Donation[]> {
  try {
    const res = await fetch(`/api/donations?limit=${limit}`, { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP error ${res.status}`);
    const json = await res.json();
    return sortDonationsByLatest((json.data || []).map(mapDonationRow));
  } catch (err) {
    console.warn('getRecentDonations warning:', err);
    return [];
  }
}

export interface CreateDonationInput extends Omit<Donation, 'id'> {
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  razorpaySignature?: string;
}

export async function createDonation(donation: CreateDonationInput): Promise<Donation> {
  const res = await fetch('/api/donations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(donation),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || `HTTP error ${res.status}`);
  if (!json.success && !json.data) throw new Error(json.error || 'Failed to create donation');
  return mapDonationRow(json.data);
}

export async function updateDonationStatus(
  id: string,
  status: Donation['status'],
  rejectionReason?: string
): Promise<void> {
  const res = await fetch('/api/donations', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id, status, rejectionReason, rejection_reason: rejectionReason }),
  });
  if (!res.ok) throw new Error(`HTTP error ${res.status}`);
}

export async function updateDonation(
  id: string,
  updates: Partial<Donation>
): Promise<Donation> {
  const res = await fetch('/api/donations', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id, ...updates }),
  });
  if (!res.ok) throw new Error(`HTTP error ${res.status}`);
  const json = await res.json();
  if (!json.success && !json.data) throw new Error(json.error || 'Failed to update donation');
  return mapDonationRow(json.data);
}
