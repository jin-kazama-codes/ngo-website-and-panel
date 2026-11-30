import {
  corsJson,
  corsOptions,
  verifyAndInspectRazorpayPayment,
} from '@/lib/razorpay';

export const dynamic = 'force-dynamic';

export async function OPTIONS() {
  return corsOptions();
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const orderId = String(body.razorpay_order_id || body.orderId || '').trim();
    const paymentId = String(body.razorpay_payment_id || body.paymentId || '').trim();
    const signature = String(body.razorpay_signature || body.signature || '').trim();
    const expectedAmountRaw = body.expectedAmountINR ?? body.amountINR;
    const expectedAmountINR =
      expectedAmountRaw !== undefined && expectedAmountRaw !== null && Number.isFinite(Number(expectedAmountRaw))
        ? Number(expectedAmountRaw)
        : undefined;

    const verified = await verifyAndInspectRazorpayPayment({
      orderId,
      paymentId,
      signature,
      expectedAmountINR,
    });

    return corsJson({
      success: true,
      data: verified,
    });
  } catch (err: any) {
    const msg = err?.message || 'Payment verification failed.';
    const status = msg.includes('not configured') || msg.includes('missing on the server') ? 500 : 400;
    console.error('POST /api/razorpay/verify-payment error:', msg);
    return corsJson({ success: false, error: msg }, { status });
  }
}

