'use client';

import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { BellRing, Calendar, CreditCard, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useLanguage } from '../context/LanguageContext';
import { getMonthlyPayments, MonthlyPaymentRecord } from '../services/monthlyPaymentService';
import { getFemaleFamilyMembers } from '../services/memberService';
import {
  FEMALE_MONTHLY_FEE_INR,
  PRIMARY_MONTHLY_FEE_INR,
  formatBillingMonthLabel,
  getBillingMonthKey,
  isMonthlyOptedIn,
} from '../lib/monthlyPaymentUtils';
import { FemaleFamilyMember, User } from '../types';

let hasShownPortalPopup = false;

interface MonthlyPaymentReminderProps {
  user: User | null | undefined;
  showPopupOnMount?: boolean;
  onPayPress?: () => void;
}

export const MonthlyPaymentReminder: React.FC<MonthlyPaymentReminderProps> = ({
  user,
  showPopupOnMount = false,
  onPayPress,
}) => {
  const router = useRouter();
  const { language } = useLanguage();

  const tr = (hi: string, ur: string, en: string) => {
    if (language === 'hi') return hi;
    if (language === 'ur') return ur;
    return en;
  };

  const [records, setRecords] = useState<MonthlyPaymentRecord[]>([]);
  const [femaleMembers, setFemaleMembers] = useState<FemaleFamilyMember[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [popupOpen, setPopupOpen] = useState(false);

  const currentMonth = getBillingMonthKey();
  const monthLabel = formatBillingMonthLabel(currentMonth, language);

  const loadReminderData = useCallback(async () => {
    if (!user?.id) {
      setLoaded(false);
      return;
    }
    try {
      const [payments, females] = await Promise.all([
        getMonthlyPayments({ userId: user.id, limit: 100 }).catch(() => []),
        getFemaleFamilyMembers(user.id).catch(() => []),
      ]);
      setRecords(payments || []);
      setFemaleMembers(females || []);
    } finally {
      setLoaded(true);
    }
  }, [user?.id]);

  useEffect(() => {
    loadReminderData();
    const onUpdated = () => loadReminderData();
    window.addEventListener('mfct:donations-updated', onUpdated);
    return () => window.removeEventListener('mfct:donations-updated', onUpdated);
  }, [loadReminderData]);

  const { totalDue, unpaidLabels } = useMemo(() => {
    if (!user?.id || !loaded) return { totalDue: 0, unpaidLabels: [] as string[] };

    const monthPayments = records.filter((r) => {
      if (r.status === 'rejected') return false;
      const m = r.billingMonth || r.billing_month || '';
      return m === currentMonth;
    });

    const primaryPaid = monthPayments.some((r) => r.memberType !== 'secondary');
    const paidFemaleIds = new Set(
      monthPayments
        .filter((r) => r.memberType === 'secondary')
        .map((r) => r.femaleMemberId || r.female_member_id || '')
        .filter(Boolean)
    );

    let due = 0;
    const labels: string[] = [];

    const primaryOptedIn = isMonthlyOptedIn(user.monthly_payment ?? user.monthlyPayment);
    if (primaryOptedIn && !primaryPaid) {
      due += PRIMARY_MONTHLY_FEE_INR;
      labels.push(`${user.name || tr('प्राथमिक सदस्य', 'پرائمری ممبر', 'Primary Member')} (₹${PRIMARY_MONTHLY_FEE_INR})`);
    }

    for (const fm of femaleMembers) {
      if (fm.status === 'rejected') continue;
      if (isMonthlyOptedIn(fm.monthly_payment) && !paidFemaleIds.has(fm.id)) {
        due += FEMALE_MONTHLY_FEE_INR;
        labels.push(`${fm.name} (₹${FEMALE_MONTHLY_FEE_INR})`);
      }
    }

    return { totalDue: due, unpaidLabels: labels };
  }, [user, loaded, records, femaleMembers, currentMonth, language]);

  useEffect(() => {
    if (showPopupOnMount && loaded && totalDue > 0 && !hasShownPortalPopup) {
      hasShownPortalPopup = true;
      setPopupOpen(true);
    }
  }, [showPopupOnMount, loaded, totalDue]);

  if (!user?.id || !loaded || totalDue <= 0) {
    return null;
  }

  const handlePayNow = () => {
    setPopupOpen(false);
    if (onPayPress) {
      onPayPress();
    } else {
      router.push('/admin?tab=monthly_payments');
    }
  };

  return (
    <>
      {/* Reminder Banner Card */}
      <div className="rounded-2xl border border-amber-300 dark:border-amber-700/60 bg-amber-50 dark:bg-amber-950/30 p-4 sm:p-5 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-amber-500/20 flex items-center justify-center shrink-0">
              <BellRing className="w-5 h-5 text-amber-600 dark:text-amber-400" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-extrabold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                  {tr('मासिक भुगतान रिमाइंडर', 'ماہانہ ادائیگی یاددہانی', 'Monthly Payment Reminder')}
                </span>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-amber-500/20 text-amber-800 dark:text-amber-300">
                  {monthLabel}
                </span>
              </div>
              <p className="text-base font-black text-slate-900 dark:text-white mt-0.5">
                {tr(
                  `आपका ₹${totalDue} मासिक शुल्क बाकी है`,
                  `آپ کا ₹${totalDue} ماہانہ فیس باقی ہے`,
                  `Your ₹${totalDue} monthly fee is due`
                )}
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                {unpaidLabels.join(' • ')}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handlePayNow}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold shadow-sm transition-all cursor-pointer shrink-0"
          >
            <CreditCard className="w-4 h-4" />
            {tr(`अभी भुगतान करें (₹${totalDue})`, `ابھی ادا کریں (₹${totalDue})`, `Pay Now (₹${totalDue})`)}
          </button>
        </div>
      </div>

      {/* Auto Popup Modal on Portal / Dashboard */}
      {popupOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700/60 p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <div className="w-12 h-12 rounded-2xl bg-amber-100 dark:bg-amber-950 flex items-center justify-center">
                <BellRing className="w-6 h-6 text-amber-600" />
              </div>
              <button
                type="button"
                onClick={() => setPopupOpen(false)}
                className="p-2 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <h3 className="text-lg font-black text-slate-900 dark:text-white">
              {tr('मासिक सहयोग रिमाइंडर', 'ماہانہ تعاون یاددہانی', 'Monthly Support Reminder')}
            </h3>
            <div className="inline-flex items-center gap-1.5 mt-1 mb-3 text-xs font-bold text-amber-700 dark:text-amber-400">
              <Calendar className="w-3.5 h-3.5" />
              <span>{monthLabel}</span>
            </div>

            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed mb-3">
              {tr(
                `आपने मासिक भुगतान सक्रिय किया हुआ है, लेकिन ${monthLabel} के लिए ₹${totalDue} का भुगतान अभी बाकी है:`,
                `آپ نے ماہانہ ادائیگی آن کی ہوئی ہے، لیکن ${monthLabel} کے لیے ₹${totalDue} کی ادائیگی باقی ہے:`,
                `You have opted into monthly support, and your payment of ₹${totalDue} for ${monthLabel} is pending:`
              )}
            </p>

            <div className="rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-3.5 mb-5 space-y-1.5">
              {unpaidLabels.map((lbl, idx) => (
                <p key={idx} className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  • {lbl}
                </p>
              ))}
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setPopupOpen(false)}
                className="flex-1 py-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                {tr('बाद में', 'بعد میں', 'Later')}
              </button>
              <button
                type="button"
                onClick={handlePayNow}
                className="flex-[2] py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow-md cursor-pointer"
              >
                <CreditCard className="w-4 h-4" />
                {tr(`₹${totalDue} भुगतान करें`, `₹${totalDue} ادا کریں`, `Pay ₹${totalDue} Now`)}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
