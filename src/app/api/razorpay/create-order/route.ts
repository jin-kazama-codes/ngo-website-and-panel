import {
  corsJson,
  corsOptions,
  createRazorpayOrder,
  RazorpayPurpose,
} from '@/lib/razorpay';

export const dynamic = 'force-dynamic';

export async function OPTIONS() {
  return corsOptions();
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const rawPurpose = String(body.purpose || 'donation').trim();
    const purpose: RazorpayPurpose =
      rawPurpose === 'membership' || rawPurpose === 'female_member'
        ? rawPurpose
        : 'donation';

    const amountINR = Number(body.amountINR ?? body.amount ?? 0);
    const receipt = typeof body.receipt === 'string' ? body.receipt : undefined;
    const notes =
      body.notes && typeof body.notes === 'object' ? (body.notes as Record<string, string>) : undefined;

    const order = await createRazorpayOrder({
      amountINR,
      purpose,
      receipt,
      notes,
    });

    return corsJson({
      success: true,
      data: order,
    });
  } catch (err: any) {
    const msg = err?.message || 'Failed to create Razorpay order.';
    const status = msg.includes('not configured') || msg.includes('missing on the server') ? 500 : 400;
    console.error('POST /api/razorpay/create-order error:', msg);
    return corsJson({ success: false, error: msg }, { status });
  }
}

