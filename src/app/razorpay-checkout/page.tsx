'use client';

import React, { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { CheckCircle2, Loader2, ShieldCheck, AlertCircle, ArrowLeft } from 'lucide-react';
import { loadRazorpayScript } from '@/lib/razorpayClient';

type CheckoutPhase = 'loading' | 'ready' | 'verifying' | 'success' | 'cancelled' | 'error';

function isAllowedRedirectUrl(url: string): boolean {
  const trimmed = url.trim();
  return (
    trimmed.startsWith('mfcttrust://') ||
    trimmed.startsWith('exp://') ||
    trimmed.startsWith('exps://') ||
    trimmed.startsWith('http://localhost') ||
    trimmed.startsWith('http://127.0.0.1') ||
    trimmed.startsWith('https://')
  );
}

function appendQueryParams(base: string, params: Record<string, string>): string {
  const qs = new URLSearchParams(params).toString();
  const sep = base.includes('?') ? '&' : '?';
  return `${base}${sep}${qs}`;
}

function RazorpayBridgeContent() {
  const searchParams = useSearchParams();
  const orderId = (searchParams.get('orderId') || '').trim();
  const subscriptionId = (searchParams.get('subscriptionId') || '').trim();
  const targetType = (searchParams.get('targetType') || '').trim();
  const userId = (searchParams.get('userId') || '').trim();
  const femaleMemberId = (searchParams.get('femaleMemberId') || '').trim();
  const isSubscription = Boolean(subscriptionId);
  const amountPaise = Number(searchParams.get('amount') || '0');
  const keyId = (
    searchParams.get('keyId') ||
    process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID ||
    ''
  ).trim();
  const description = (searchParams.get('description') || 'MFCT Payment').trim();
  const prefillName = (searchParams.get('prefillName') || '').trim();
  const prefillContact = (searchParams.get('prefillContact') || '').trim();
  const prefillEmail = (searchParams.get('prefillEmail') || '').trim();
  const rawRedirectUrl = (searchParams.get('redirectUrl') || 'mfcttrust://razorpay-callback').trim();
  const safeRedirectUrl = isAllowedRedirectUrl(rawRedirectUrl)
    ? rawRedirectUrl
    : 'mfcttrust://razorpay-callback';

  const [phase, setPhase] = useState<CheckoutPhase>('loading');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [callbackHref, setCallbackHref] = useState<string>('');
  const openedRef = useRef(false);

  const amountINR = Number.isFinite(amountPaise) && amountPaise > 0 ? amountPaise / 100 : 0;

  const navigateBack = useCallback(
    (params: Record<string, string>) => {
      const target = appendQueryParams(safeRedirectUrl, params);
      setCallbackHref(target);
      if (typeof window !== 'undefined') {
        window.location.replace(target);
      }
    },
    [safeRedirectUrl]
  );

  const launchRazorpay = useCallback(async () => {
    if ((!orderId && !subscriptionId) || !keyId || (!isSubscription && (!Number.isFinite(amountPaise) || amountPaise <= 0))) {
      setPhase('error');
      setErrorMessage('Invalid payment parameters.');
      return;
    }

    setPhase('loading');
    setErrorMessage('');

    const loaded = await loadRazorpayScript();
    if (!loaded || !window.Razorpay) {
      setPhase('error');
      setErrorMessage('Failed to load Razorpay Checkout. Check your connection and retry.');
      return;
    }

    setPhase('ready');

    const checkoutOptions: Record<string, any> = {
      key: keyId,
      name: 'Mohammad Faeem Charitable Trust',
      description,
      image: `${window.location.origin}/mfct-logo.png`,
      prefill: {
        name: prefillName,
        contact: prefillContact,
        email: prefillEmail,
      },
      theme: {
        color: '#0f3322',
      },
      handler: async (response: {
        razorpay_order_id?: string;
        razorpay_subscription_id?: string;
        razorpay_payment_id: string;
        razorpay_signature: string;
      }) => {
        setPhase('verifying');
        try {
          if (isSubscription) {
            const subId = response.razorpay_subscription_id || subscriptionId;
            const verifyRes = await fetch('/api/razorpay/verify-subscription', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                razorpay_subscription_id: subId,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
                targetType: targetType || undefined,
                userId: userId || undefined,
                femaleMemberId: femaleMemberId || undefined,
              }),
            });
            const verifyJson = await verifyRes.json().catch(() => ({}));
            if (!verifyRes.ok || !verifyJson?.success || !verifyJson?.data?.verified) {
              const errMsg = verifyJson?.error || 'Subscription verification failed.';
              setPhase('error');
              setErrorMessage(errMsg);
              setCallbackHref(
                appendQueryParams(safeRedirectUrl, {
                  status: 'failed',
                  error: errMsg,
                })
              );
              return;
            }

            setPhase('success');
            navigateBack({
              status: 'success',
              razorpay_subscription_id: subId,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
              subscriptionStatus: String(verifyJson.data.subscriptionStatus || 'active'),
              method: String(verifyJson.data.method || 'upi'),
              paymentMethodLabel: String(verifyJson.data.paymentMethodLabel || 'Razorpay AutoPay'),
              amountINR: String(verifyJson.data.amountINR ?? amountINR),
              nextChargeAt: String(verifyJson.data.nextChargeAt || ''),
            });
            return;
          }

          const verifyRes = await fetch('/api/razorpay/verify-payment', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              razorpay_order_id: response.razorpay_order_id || orderId,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
              expectedAmountINR: amountINR,
            }),
          });
          const verifyJson = await verifyRes.json().catch(() => ({}));
          if (!verifyRes.ok || !verifyJson?.success || !verifyJson?.data?.verified) {
            const errMsg = verifyJson?.error || 'Server payment verification failed.';
            setPhase('error');
            setErrorMessage(errMsg);
            setCallbackHref(
              appendQueryParams(safeRedirectUrl, {
                status: 'failed',
                error: errMsg,
              })
            );
            return;
          }

          setPhase('success');
          navigateBack({
            status: 'success',
            razorpay_order_id: response.razorpay_order_id || orderId,
            razorpay_payment_id: response.razorpay_payment_id,
            razorpay_signature: response.razorpay_signature,
            method: String(verifyJson.data.method || 'online'),
            paymentMethodLabel: String(verifyJson.data.paymentMethodLabel || 'Razorpay'),
            amountINR: String(verifyJson.data.amountINR ?? amountINR),
          });
        } catch (err: any) {
          const errMsg = err?.message || 'Could not verify payment.';
          setPhase('error');
          setErrorMessage(errMsg);
          setCallbackHref(
            appendQueryParams(safeRedirectUrl, {
              status: 'failed',
              error: errMsg,
            })
          );
        }
      },
      modal: {
        ondismiss: () => {
          setPhase('cancelled');
          navigateBack({ status: 'cancelled' });
        },
      },
    };

    if (isSubscription) {
      checkoutOptions.subscription_id = subscriptionId;
    } else {
      checkoutOptions.order_id = orderId;
      checkoutOptions.amount = amountPaise;
      checkoutOptions.currency = 'INR';
    }

    const rzp = new window.Razorpay(checkoutOptions);

    rzp.on('payment.failed', (failure: any) => {
      const errMsg =
        failure?.error?.description || failure?.error?.reason || 'Payment failed.';
      setPhase('error');
      setErrorMessage(errMsg);
      setCallbackHref(
        appendQueryParams(safeRedirectUrl, {
          status: 'failed',
          error: errMsg,
        })
      );
    });

    rzp.open();
  }, [
    amountINR,
    amountPaise,
    description,
    femaleMemberId,
    isSubscription,
    keyId,
    navigateBack,
    orderId,
    prefillContact,
    prefillEmail,
    prefillName,
    safeRedirectUrl,
    subscriptionId,
    targetType,
    userId,
  ]);

  useEffect(() => {
    if (openedRef.current) return;
    openedRef.current = true;
    void launchRazorpay();
  }, [launchRazorpay]);

  return (
    <div
      className="min-h-screen flex items-center justify-center p-5"
      style={{ background: 'radial-gradient(circle at top, #0f3322 0%, #061910 100%)' }}
    >
      <div className="w-full max-w-md rounded-3xl bg-white p-7 shadow-2xl border border-amber-200/50 text-center space-y-5">
        <div className="flex flex-col items-center gap-2">
          <img
            src="/mfct-logo.png"
            alt="MFCT"
            className="w-14 h-14 rounded-full border-2 border-[#c8a84b] object-cover"
          />
          <p className="text-[11px] font-extrabold uppercase tracking-widest text-emerald-800">
            Mohammad Faeem Charitable Trust
          </p>
          {amountINR > 0 && (
            <p className="text-2xl font-black text-[#0f3322]">
              ₹{amountINR.toLocaleString('en-IN')}
            </p>
          )}
          <p className="text-xs text-slate-500">{description}</p>
        </div>

        {(phase === 'loading' || phase === 'ready') && (
          <div className="space-y-4 py-2">
            <div className="flex items-center justify-center gap-2 text-emerald-700 font-bold text-sm">
              <Loader2 className="w-5 h-5 animate-spin" />
              <span>
                {phase === 'loading'
                  ? 'Loading Razorpay Secure Checkout...'
                  : 'Complete payment in the Razorpay window...'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => void launchRazorpay()}
              className="w-full py-3.5 rounded-2xl font-bold text-sm text-[#f0c868] cursor-pointer"
              style={{ background: 'linear-gradient(135deg, #1a3c2c 0%, #0f3322 100%)' }}
            >
              Open Razorpay Checkout
            </button>
            <button
              type="button"
              onClick={() => navigateBack({ status: 'cancelled' })}
              className="w-full py-2.5 rounded-xl text-xs font-bold text-slate-500 hover:bg-slate-100 cursor-pointer flex items-center justify-center gap-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Cancel &amp; Return to App
            </button>
          </div>
        )}

        {phase === 'verifying' && (
          <div className="space-y-3 py-4">
            <Loader2 className="w-8 h-8 animate-spin text-emerald-700 mx-auto" />
            <p className="text-sm font-bold text-slate-800">Verifying payment...</p>
            <p className="text-xs text-slate-500">Please wait while we confirm your transaction.</p>
          </div>
        )}

        {phase === 'success' && (
          <div className="space-y-4 py-2">
            <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
            <div>
              <p className="text-base font-extrabold text-emerald-900">Payment Verified!</p>
              <p className="text-xs text-slate-500 mt-1">Returning you to the MFCT app...</p>
            </div>
            {callbackHref && (
              <a
                href={callbackHref}
                className="block w-full py-3.5 rounded-2xl font-bold text-sm text-[#f0c868]"
                style={{ background: 'linear-gradient(135deg, #1a3c2c 0%, #0f3322 100%)' }}
              >
                Return to MFCT App
              </a>
            )}
          </div>
        )}

        {phase === 'cancelled' && (
          <div className="space-y-3 py-2">
            <AlertCircle className="w-10 h-10 text-amber-500 mx-auto" />
            <p className="text-sm font-bold text-slate-800">Payment Cancelled</p>
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => void launchRazorpay()}
                className="w-full py-3 rounded-2xl font-bold text-sm text-[#f0c868] cursor-pointer"
                style={{ background: 'linear-gradient(135deg, #1a3c2c 0%, #0f3322 100%)' }}
              >
                Try Payment Again
              </button>
              {callbackHref && (
                <a
                  href={callbackHref}
                  className="block w-full py-2.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold"
                >
                  Return to App
                </a>
              )}
            </div>
          </div>
        )}

        {phase === 'error' && (
          <div className="space-y-3 py-2">
            <AlertCircle className="w-10 h-10 text-rose-500 mx-auto" />
            <p className="text-sm font-bold text-rose-700">{errorMessage || 'Payment Failed'}</p>
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => void launchRazorpay()}
                className="w-full py-3 rounded-2xl font-bold text-sm text-[#f0c868] cursor-pointer"
                style={{ background: 'linear-gradient(135deg, #1a3c2c 0%, #0f3322 100%)' }}
              >
                Retry Payment
              </button>
              <a
                href={callbackHref || appendQueryParams(safeRedirectUrl, { status: 'failed', error: errorMessage })}
                className="block w-full py-2.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold"
              >
                Return to App
              </a>
            </div>
          </div>
        )}

        <div className="pt-2 border-t border-slate-100 flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
          <span>256-bit Encrypted Payment via Razorpay</span>
        </div>
      </div>
    </div>
  );
}

export default function RazorpayCheckoutBridgePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#061910] text-white text-sm font-bold">
          Loading Secure Checkout...
        </div>
      }
    >
      <RazorpayBridgeContent />
    </Suspense>
  );
}

