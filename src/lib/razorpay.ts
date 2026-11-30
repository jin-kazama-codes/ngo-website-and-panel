import crypto from 'node:crypto';
import { NextResponse } from 'next/server';

export type RazorpayPurpose = 'donation' | 'membership' | 'female_member';

export interface RazorpayOrderResult {
  orderId: string;
  amount: number; // in paise
  amountINR: number;
  currency: 'INR';
  receipt: string;
  keyId: string;
}

export interface VerifiedRazorpayPayment {
  verified: true;
  orderId: string;
  paymentId: string;
  amountINR: number;
  method: string;
  paymentMethodLabel: string;
  status: string;
}

export const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PATCH, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

export function corsJson(data: unknown, init?: ResponseInit) {
  return NextResponse.json(data, {
    ...init,
    headers: {
      ...CORS_HEADERS,
      ...(init?.headers || {}),
    },
  });
}

export function corsOptions() {
  return new NextResponse(null, {
    status: 204,
    headers: CORS_HEADERS,
  });
}

export function getRazorpayConfig(): { keyId: string; keySecret: string } {
  const keyId = (
    process.env.RAZORPAY_KEY_ID ||
    process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID ||
    ''
  ).trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();

  if (!keyId || keyId.includes('*')) {
    throw new Error('Razorpay Key ID (RAZORPAY_KEY_ID) is not configured.');
  }
  if (!keySecret || /^\*+$/.test(keySecret)) {
    throw new Error(
      'Razorpay Key Secret (RAZORPAY_KEY_SECRET) is missing on the server. Please add your Razorpay secret to environment variables.'
    );
  }

  return { keyId, keySecret };
}

function getBasicAuthHeader(keyId: string, keySecret: string): string {
  return `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`;
}

export function formatRazorpayMethodLabel(method?: string | null): string {
  const m = (method || '').trim().toLowerCase();
  if (m === 'upi') return 'Razorpay (UPI)';
  if (m === 'card') return 'Razorpay (Card)';
  if (m === 'netbanking') return 'Razorpay (NetBanking)';
  if (m === 'wallet') return 'Razorpay (Wallet)';
  if (m === 'emi') return 'Razorpay (EMI)';
  if (m === 'paylater') return 'Razorpay (Pay Later)';
  return 'Razorpay';
}

export function resolveOrderAmountINR(amountINR: number, purpose: RazorpayPurpose): number {
  if (purpose === 'membership') return 100;
  if (purpose === 'female_member') return 50;
  const parsed = Number(amountINR);
  if (!Number.isFinite(parsed) || parsed < 1 || parsed > 10000000) {
    throw new Error('Donation amount must be between ₹1 and ₹1,00,00,000.');
  }
  return Math.round(parsed * 100) / 100;
}

export async function createRazorpayOrder(params: {
  amountINR: number;
  purpose: RazorpayPurpose;
  receipt?: string;
  notes?: Record<string, string>;
}): Promise<RazorpayOrderResult> {
  const { keyId, keySecret } = getRazorpayConfig();
  const resolvedAmountINR = resolveOrderAmountINR(params.amountINR, params.purpose);
  const amountPaise = Math.round(resolvedAmountINR * 100);
  const rawReceipt = (params.receipt || `mfct_${params.purpose}_${Date.now()}`).trim();
  const receipt = rawReceipt.slice(0, 40);

  const sanitizedNotes: Record<string, string> = {
    purpose: params.purpose,
  };
  if (params.notes) {
    for (const [k, v] of Object.entries(params.notes)) {
      if (v !== undefined && v !== null && String(v).trim()) {
        sanitizedNotes[k.slice(0, 32)] = String(v).trim().slice(0, 250);
      }
    }
  }

  const response = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      Authorization: getBasicAuthHeader(keyId, keySecret),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      amount: amountPaise,
      currency: 'INR',
      receipt,
      notes: sanitizedNotes,
    }),
    cache: 'no-store',
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload?.id) {
    const errMsg =
      payload?.error?.description ||
      payload?.error?.reason ||
      `Razorpay order creation failed (${response.status}).`;
    throw new Error(errMsg);
  }

  return {
    orderId: payload.id as string,
    amount: Number(payload.amount || amountPaise),
    amountINR: resolvedAmountINR,
    currency: 'INR',
    receipt: (payload.receipt as string) || receipt,
    keyId,
  };
}

export function verifyRazorpaySignature(params: {
  orderId: string;
  paymentId: string;
  signature: string;
}): boolean {
  const { keySecret } = getRazorpayConfig();
  const orderId = params.orderId.trim();
  const paymentId = params.paymentId.trim();
  const signature = params.signature.trim();

  if (!orderId || !paymentId || !signature || !/^[a-fA-F0-9]+$/.test(signature)) {
    return false;
  }

  const expectedHex = crypto
    .createHmac('sha256', keySecret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');

  const expectedBuf = Buffer.from(expectedHex, 'hex');
  const receivedBuf = Buffer.from(signature, 'hex');

  if (expectedBuf.length !== receivedBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(expectedBuf, receivedBuf);
}

export async function verifyAndInspectRazorpayPayment(params: {
  orderId: string;
  paymentId: string;
  signature: string;
  expectedAmountINR?: number;
}): Promise<VerifiedRazorpayPayment> {
  const orderId = (params.orderId || '').trim();
  const paymentId = (params.paymentId || '').trim();
  const signature = (params.signature || '').trim();

  if (!orderId || !paymentId || !signature) {
    throw new Error('Missing Razorpay payment verification parameters.');
  }

  const isSignatureValid = verifyRazorpaySignature({ orderId, paymentId, signature });
  if (!isSignatureValid) {
    throw new Error('Invalid Razorpay payment signature.');
  }

  const { keyId, keySecret } = getRazorpayConfig();
  const authHeader = getBasicAuthHeader(keyId, keySecret);

  const paymentRes = await fetch(
    `https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`,
    {
      method: 'GET',
      headers: {
        Authorization: authHeader,
      },
      cache: 'no-store',
    }
  );

  const paymentData = await paymentRes.json().catch(() => ({}));
  if (!paymentRes.ok || !paymentData?.id) {
    throw new Error(
      paymentData?.error?.description || 'Failed to verify payment status with Razorpay.'
    );
  }

  if (paymentData.order_id && paymentData.order_id !== orderId) {
    throw new Error('Razorpay payment does not belong to the expected order.');
  }

  if (paymentData.currency && paymentData.currency !== 'INR') {
    throw new Error('Unexpected payment currency.');
  }

  const paidPaise = Number(paymentData.amount || 0);
  if (
    params.expectedAmountINR !== undefined &&
    Number.isFinite(params.expectedAmountINR) &&
    Math.round(params.expectedAmountINR * 100) !== paidPaise
  ) {
    throw new Error('Paid Razorpay amount does not match the expected amount.');
  }

  let finalStatus = String(paymentData.status || '').toLowerCase();

  // Auto-capture if Razorpay returned authorized status
  if (finalStatus === 'authorized') {
    try {
      const capRes = await fetch(
        `https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}/capture`,
        {
          method: 'POST',
          headers: {
            Authorization: authHeader,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            amount: paidPaise,
            currency: 'INR',
          }),
          cache: 'no-store',
        }
      );
      const capData = await capRes.json().catch(() => ({}));
      if (capRes.ok && capData?.status) {
        finalStatus = String(capData.status).toLowerCase();
      }
    } catch (capErr) {
      console.warn('Razorpay capture attempt warning:', capErr);
    }
  }

  if (finalStatus !== 'captured' && finalStatus !== 'authorized') {
    throw new Error(`Payment is not completed (status: ${finalStatus || 'unknown'}).`);
  }

  const method = String(paymentData.method || 'online');

  return {
    verified: true,
    orderId,
    paymentId,
    amountINR: paidPaise / 100,
    method,
    paymentMethodLabel: formatRazorpayMethodLabel(method),
    status: finalStatus,
  };
}

