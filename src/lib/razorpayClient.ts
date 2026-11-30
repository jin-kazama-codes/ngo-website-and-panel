export type RazorpayPurpose = 'donation' | 'membership' | 'female_member';

export interface VerifiedWebRazorpayPayment {
  orderId: string;
  paymentId: string;
  signature: string;
  amountINR: number;
  method: string;
  paymentMethodLabel: string;
}

export class RazorpayCheckoutError extends Error {
  code: 'CANCELLED' | 'FAILED' | 'CONFIG' | 'NETWORK';
  constructor(code: 'CANCELLED' | 'FAILED' | 'CONFIG' | 'NETWORK', message: string) {
    super(message);
    this.name = 'RazorpayCheckoutError';
    this.code = code;
  }
}

interface RazorpayInstance {
  open: () => void;
  on: (event: string, handler: (response: any) => void) => void;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, any>) => RazorpayInstance;
  }
}

let razorpayScriptPromise: Promise<boolean> | null = null;

export function loadRazorpayScript(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);

  if (razorpayScriptPromise) return razorpayScriptPromise;

  razorpayScriptPromise = new Promise((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(Boolean(window.Razorpay)));
      existing.addEventListener('error', () => {
        razorpayScriptPromise = null;
        resolve(false);
      });
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => {
      razorpayScriptPromise = null;
      resolve(false);
    };
    document.body.appendChild(script);
  });

  return razorpayScriptPromise;
}

export async function openWebRazorpayCheckout(params: {
  amountINR: number;
  purpose: RazorpayPurpose;
  description: string;
  receipt?: string;
  notes?: Record<string, string>;
  prefill?: {
    name?: string;
    email?: string;
    contact?: string;
  };
}): Promise<VerifiedWebRazorpayPayment> {
  const loaded = await loadRazorpayScript();
  if (!loaded || !window.Razorpay) {
    throw new RazorpayCheckoutError(
      'NETWORK',
      'Unable to load Razorpay Checkout. Please check your internet connection and try again.'
    );
  }

  const orderRes = await fetch('/api/razorpay/create-order', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      amountINR: params.amountINR,
      purpose: params.purpose,
      receipt: params.receipt,
      notes: params.notes,
    }),
  });

  const orderJson = await orderRes.json().catch(() => ({}));
  if (!orderRes.ok || !orderJson?.success || !orderJson?.data?.orderId) {
    const msg = orderJson?.error || 'Could not initiate Razorpay payment order.';
    const isConfig = msg.toLowerCase().includes('secret') || msg.toLowerCase().includes('configured');
    throw new RazorpayCheckoutError(isConfig ? 'CONFIG' : 'NETWORK', msg);
  }

  const { orderId, amount, currency, keyId, amountINR } = orderJson.data;

  return new Promise<VerifiedWebRazorpayPayment>((resolve, reject) => {
    let settled = false;
    const finishResolve = (val: VerifiedWebRazorpayPayment) => {
      if (settled) return;
      settled = true;
      resolve(val);
    };
    const finishReject = (err: RazorpayCheckoutError) => {
      if (settled) return;
      settled = true;
      reject(err);
    };

    const rzp = new window.Razorpay!({
      key: keyId,
      amount,
      currency: currency || 'INR',
      name: 'Mohammad Faeem Charitable Trust',
      description: params.description,
      image: `${window.location.origin}/mfct-logo.png`,
      order_id: orderId,
      prefill: {
        name: params.prefill?.name || '',
        email: params.prefill?.email || '',
        contact: params.prefill?.contact || '',
      },
      notes: params.notes || {},
      theme: {
        color: '#0f3322',
      },
      handler: async (response: {
        razorpay_order_id: string;
        razorpay_payment_id: string;
        razorpay_signature: string;
      }) => {
        try {
          const verifyRes = await fetch('/api/razorpay/verify-payment', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
              expectedAmountINR: amountINR,
            }),
          });
          const verifyJson = await verifyRes.json().catch(() => ({}));
          if (!verifyRes.ok || !verifyJson?.success || !verifyJson?.data?.verified) {
            finishReject(
              new RazorpayCheckoutError(
                'FAILED',
                verifyJson?.error || 'Payment verification failed on the server.'
              )
            );
            return;
          }

          finishResolve({
            orderId: response.razorpay_order_id,
            paymentId: response.razorpay_payment_id,
            signature: response.razorpay_signature,
            amountINR: verifyJson.data.amountINR ?? amountINR,
            method: verifyJson.data.method || 'online',
            paymentMethodLabel: verifyJson.data.paymentMethodLabel || 'Razorpay',
          });
        } catch (err: any) {
          finishReject(
            new RazorpayCheckoutError(
              'NETWORK',
              err?.message || 'Network error while verifying Razorpay payment.'
            )
          );
        }
      },
      modal: {
        ondismiss: () => {
          finishReject(
            new RazorpayCheckoutError('CANCELLED', 'Payment was cancelled before completion.')
          );
        },
      },
    });

    rzp.on('payment.failed', (failure: any) => {
      const reason =
        failure?.error?.description ||
        failure?.error?.reason ||
        'Payment failed. Please try again.';
      finishReject(new RazorpayCheckoutError('FAILED', reason));
    });

    rzp.open();
  });
}

