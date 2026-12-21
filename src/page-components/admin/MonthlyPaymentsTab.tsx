import React, { useEffect, useMemo, useState, useCallback } from 'react';
import { Donation, User, UserRole } from '../../types';
import {
  Calendar,
  Download,
  User as UserIcon,
  Users,
  Heart,
  CheckCircle2,
  Clock,
  AlertCircle,
  IndianRupee,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Search,
} from 'lucide-react';
import { DarkListSkeleton } from '../../components/Skeletons';
import { getMonthlyPayments, MonthlyPaymentRecord } from '../../services/monthlyPaymentService';
import { useLanguage } from '../../context/LanguageContext';
import { downloadDonationPaymentSlip } from '../../lib/donationPaymentSlip';
import { formatBillingMonthLabel, parseMonthlyBreakdown } from '../../lib/monthlyPaymentUtils';

interface MonthlyPaymentsTabProps {
  activeUser: User;
  currentRole?: UserRole;
}

type MemberFilter = 'all' | 'primary' | 'secondary';

export const MonthlyPaymentsTab: React.FC<MonthlyPaymentsTabProps> = ({
  activeUser,
  currentRole,
}) => {
  const { language } = useLanguage();
  const tr = (hi: string, ur: string, en: string) => {
    if (language === 'hi') return hi;
    if (language === 'ur') return ur;
    return en;
  };

  const isAdminViewer =
    currentRole === 'super_admin' ||
    currentRole === 'executive_admin' ||
    currentRole === 'district_finance_coord' ||
    activeUser?.role === 'super_admin' ||
    activeUser?.role === 'executive_admin';

  const [records, setRecords] = useState<MonthlyPaymentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [memberFilter, setMemberFilter] = useState<MemberFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const loadMonthlyPayments = useCallback(async () => {
    try {
      setLoading(true);
      const data = await getMonthlyPayments(
        isAdminViewer ? { limit: 300 } : { userId: activeUser.id, limit: 200 }
      );
      setRecords(data);
    } catch (err) {
      console.error('Error fetching monthly payments:', err);
    } finally {
      setLoading(false);
    }
  }, [activeUser?.id, isAdminViewer]);

  useEffect(() => {
    if (activeUser?.id || isAdminViewer) {
      loadMonthlyPayments();
    }
  }, [activeUser?.id, isAdminViewer, loadMonthlyPayments]);

  useEffect(() => {
    const onUpdated = () => loadMonthlyPayments();
    window.addEventListener('mfct:donations-updated', onUpdated);
    return () => window.removeEventListener('mfct:donations-updated', onUpdated);
  }, [loadMonthlyPayments]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return records.filter((rec) => {
      if (memberFilter === 'primary' && rec.memberType === 'secondary') return false;
      if (memberFilter === 'secondary' && rec.memberType === 'primary') return false;
      if (!q) return true;
      return (
        (rec.donorName || '').toLowerCase().includes(q) ||
        (rec.femaleMemberName || '').toLowerCase().includes(q) ||
        (rec.utrNumber || '').toLowerCase().includes(q) ||
        (rec.receiptNumber || '').toLowerCase().includes(q) ||
        (rec.billingMonth || '').toLowerCase().includes(q) ||
        (rec.campaignTitle || '').toLowerCase().includes(q)
      );
    });
  }, [records, memberFilter, searchQuery]);

  const totalAmount = useMemo(
    () => records.reduce((sum, r) => sum + Number(r.amountINR || 0), 0),
    [records]
  );
  const primaryTotal = useMemo(
    () =>
      records
        .filter((r) => r.memberType === 'primary')
        .reduce((sum, r) => sum + Number(r.amountINR || 0), 0),
    [records]
  );
  const secondaryTotal = useMemo(
    () =>
      records
        .filter((r) => r.memberType === 'secondary')
        .reduce((sum, r) => sum + Number(r.amountINR || 0), 0),
    [records]
  );
  const verifiedCount = useMemo(
    () => records.filter((r) => r.status === 'verified').length,
    [records]
  );

  const primaryCount = useMemo(
    () => records.filter((r) => r.memberType === 'primary').length,
    [records]
  );
  const secondaryCount = useMemo(
    () => records.filter((r) => r.memberType === 'secondary').length,
    [records]
  );

  const totalPages = Math.max(1, Math.ceil(filteredRecords.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedRecords = useMemo(
    () => filteredRecords.slice((safePage - 1) * pageSize, safePage * pageSize),
    [filteredRecords, safePage, pageSize]
  );

  const handleFilterChange = (next: MemberFilter) => {
    setMemberFilter(next);
    setPage(1);
  };

  return (
    <div className="rounded-3xl space-y-6 transition-all">
      {/* Header Banner */}
      <div
        className="rounded-3xl p-6 sm:p-8 text-white shadow-xl relative overflow-hidden flex flex-col lg:flex-row lg:items-center justify-between gap-6"
        style={{
          background: 'linear-gradient(135deg, var(--mfct-dark-green) 0%, #0a1c12 100%)',
          border: '1px solid rgba(200,168,75,0.3)',
          boxShadow: 'var(--shadow-card)',
        }}
      >
        <div className="space-y-2 z-10">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider bg-amber-400/15 text-amber-300 border border-amber-400/30">
            <Calendar className="w-3.5 h-3.5" />
            {tr('मासिक भुगतान रिकॉर्ड', 'ماہانہ ادائیگی ریکارڈ', 'Monthly Payment Ledger')}
          </div>
          <h2 className="text-2xl sm:text-3xl font-black tracking-tight">
            {tr('मासिक भुगतान (Monthly Payment)', 'ماہانہ ادائیگی (Monthly Payment)', 'Monthly Payments')}
          </h2>
          <p className="text-xs sm:text-sm text-emerald-100/80 max-w-2xl">
            {isAdminViewer
              ? tr(
                  'सभी प्राथमिक (Primary) और द्वितीयक / महिला (Secondary) सदस्यों का मासिक भुगतान अलग से monthly_payments तालिका में सहेजा और दिखाया जाता है।',
                  'تمام پرائمری اور سیکنڈری / خواتین اراکین کی ماہانہ ادائیگیاں الگ monthly_payments ٹیبل میں محفوظ کی جاتی ہیں۔',
                  'All Primary and Secondary (Female Family) member monthly payments stored separately in the monthly_payments table.'
                )
              : tr(
                  'आपका और आपके परिवार की महिला सदस्यों (Secondary Member) का सभी मासिक भुगतान यहाँ दिखाई देता है।',
                  'آپ اور آپ کے خاندان کی خواتین اراکین (Secondary Member) کی تمام ماہانہ ادائیگیاں یہاں دکھائی دیتی ہیں۔',
                  'Your Primary and Secondary (Female Family) member monthly payment history is tracked separately here.'
                )}
          </p>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-2xl p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-semibold mb-1">
            <span>{tr('कुल मासिक भुगतान', 'کل ماہانہ ادائیگی', 'Total Monthly Paid')}</span>
            <IndianRupee className="w-4 h-4 text-emerald-500" />
          </div>
          <p className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white font-mono">
            ₹{totalAmount.toLocaleString('en-IN')}
          </p>
          <p className="text-[11px] text-slate-400 mt-0.5">
            {records.length} {tr('रिकॉर्ड', 'ریکارڈ', 'records')}
          </p>
        </div>

        <div className="rounded-2xl p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-semibold mb-1">
            <span>{tr('सत्यापित भुगतान', 'تصدیق شدہ ادائیگی', 'Verified Payments')}</span>
            <CheckCircle2 className="w-4 h-4 text-amber-500" />
          </div>
          <p className="text-xl sm:text-2xl font-black text-emerald-600 dark:text-emerald-400 font-mono">
            {verifiedCount}
          </p>
          <p className="text-[11px] text-slate-400 mt-0.5">
            {tr('ऑटो-पे व सत्यापित', 'آٹو پے اور تصدیق شدہ', 'AutoPay & verified')}
          </p>
        </div>

        <div className="rounded-2xl p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-semibold mb-1">
            <span>{tr('प्राथमिक सदस्य', 'پرائمری ممبر', 'Primary Member')}</span>
            <UserIcon className="w-4 h-4 text-blue-500" />
          </div>
          <p className="text-xl sm:text-2xl font-black text-blue-600 dark:text-blue-400 font-mono">
            ₹{primaryTotal.toLocaleString('en-IN')}
          </p>
          <p className="text-[11px] text-slate-400 mt-0.5">
            {primaryCount} {tr('भुगतान', 'ادائیگیاں', 'payments')}
          </p>
        </div>

        <div className="rounded-2xl p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-semibold mb-1">
            <span>{tr('द्वितीयक सदस्य', 'سیکنڈری ممبر', 'Secondary Member')}</span>
            <Heart className="w-4 h-4 text-pink-500" />
          </div>
          <p className="text-xl sm:text-2xl font-black text-pink-600 dark:text-pink-400 font-mono">
            ₹{secondaryTotal.toLocaleString('en-IN')}
          </p>
          <p className="text-[11px] text-slate-400 mt-0.5">
            {secondaryCount} {tr('भुगतान', 'ادائیگیاں', 'payments')}
          </p>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: 'all', label: tr('सभी', 'تمام', 'All'), count: records.length, icon: Users },
              { id: 'primary', label: tr('प्राथमिक सदस्य', 'پرائمری ممبر', 'Primary Member'), count: primaryCount, icon: UserIcon },
              { id: 'secondary', label: tr('द्वितीयक सदस्य', 'سیکنڈری ممبر', 'Secondary Member'), count: secondaryCount, icon: Heart },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = memberFilter === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => handleFilterChange(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                  active
                    ? 'bg-emerald-700 text-white border-emerald-700 shadow-sm'
                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                    active ? 'bg-white/20 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setPage(1);
            }}
            placeholder={tr('नाम, UTR या माह खोजें...', 'نام، UTR یا مہینہ تلاش کریں...', 'Search name, UTR, month...')}
            className="w-full pl-9 pr-3 py-2 rounded-xl text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500/30"
          />
        </div>
      </div>

      {/* Table Container */}
      <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-6">
            <DarkListSkeleton items={5} />
          </div>
        ) : filteredRecords.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <div className="w-14 h-14 rounded-2xl mx-auto flex items-center justify-center bg-slate-100 dark:bg-slate-800 text-slate-400">
              <Calendar className="w-7 h-7" />
            </div>
            <h3 className="font-bold text-slate-800 dark:text-slate-200 text-sm">
              {tr('कोई मासिक भुगतान नहीं मिला', 'کوئی ماہانہ ادائیگی نہیں ملی', 'No monthly payments found')}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              {tr(
                'जब भी प्राथमिक या द्वितीयक सदस्य का मासिक भुगतान किया जाएगा, वह यहाँ दिखाई देगा।',
                'جب بھی پرائمری یا سیکنڈری ممبر کی ماہانہ ادائیگی کی جائے گی، وہ یہاں دکھائی دے گی۔',
                'Once a Primary or Secondary member monthly payment is made, it will appear here.'
              )}
            </p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-700 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <th className="px-4 py-3 text-center w-10">#</th>
                    <th className="px-3 py-3">{tr('सदस्य प्रकार', 'رکن کی قسم', 'Member Type')}</th>
                    <th className="px-3 py-3">{tr('सदस्य / विवरण', 'رکن / تفصیل', 'Member / Details')}</th>
                    <th className="px-3 py-3">{tr('माह', 'مہینہ', 'Month')}</th>
                    <th className="px-3 py-3">{tr('स्थिति', 'حیثیت', 'Status')}</th>
                    <th className="px-3 py-3">{tr('दिनांक', 'تاریخ', 'Date')}</th>
                    <th className="px-3 py-3">{tr('UTR / रेफ', 'UTR / ریفرنس', 'UTR / Ref')}</th>
                    <th className="px-3 py-3 text-right">{tr('राशि', 'رقم', 'Amount')}</th>
                    <th className="px-3 py-3 text-right">{tr('पर्ची', 'پرچی', 'Slip')}</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedRecords.map((rec, idx) => {
                    const rowIndex = (safePage - 1) * pageSize + idx;
                    const breakdown = parseMonthlyBreakdown(rec.monthlyBreakdown ?? rec.monthly_breakdown);
                    const monthLabel = rec.billingMonth
                      ? formatBillingMonthLabel(rec.billingMonth, language)
                      : '—';
                    const dateStr = rec.date
                      ? (() => {
                          const d = new Date(rec.date);
                          return isNaN(d.getTime())
                            ? rec.date
                            : d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
                        })()
                      : '—';

                    const isSecondary = rec.memberType === 'secondary';

                    return (
                      <tr
                        key={rec.id}
                        className={`border-b border-slate-100 dark:border-slate-800 transition-colors ${
                          idx % 2 === 0
                            ? 'bg-white dark:bg-slate-900'
                            : 'bg-slate-50/50 dark:bg-slate-800/30'
                        } hover:bg-emerald-50/40 dark:hover:bg-emerald-950/20`}
                      >
                        <td className="px-4 py-3 text-center text-xs font-mono text-slate-400">
                          {rowIndex + 1}
                        </td>

                        <td className="px-3 py-3 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                              isSecondary
                                ? 'bg-pink-50 text-pink-700 border-pink-200 dark:bg-pink-950/40 dark:text-pink-300 dark:border-pink-800'
                                : 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800'
                            }`}
                          >
                            {isSecondary ? (
                              <Heart className="w-3 h-3" />
                            ) : (
                              <UserIcon className="w-3 h-3" />
                            )}
                            {isSecondary
                              ? tr('द्वितीयक', 'سیکنڈری', 'Secondary')
                              : tr('प्राथमिक', 'پرائمری', 'Primary')}
                          </span>
                        </td>

                        <td className="px-3 py-3 min-w-[160px]">
                          <p className="text-xs font-bold text-slate-900 dark:text-white truncate max-w-[230px]">
                            {isSecondary && rec.femaleMemberName ? rec.femaleMemberName : rec.donorName}
                          </p>
                          <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate max-w-[230px]">
                            {isSecondary ? `${tr('प्राथमिक:', 'پرائمری:', 'Primary:')} ${rec.donorName}` : rec.campaignTitle}
                          </p>
                          {breakdown && breakdown.length > 0 && (
                            <div className="flex flex-wrap gap-1 mt-0.5">
                              {breakdown.map((b, bIdx) => (
                                <span
                                  key={`${b.targetId}-${bIdx}`}
                                  className="text-[9px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                                >
                                  {b.name}: ₹{b.amountINR}
                                </span>
                              ))}
                            </div>
                          )}
                        </td>

                        <td className="px-3 py-3 text-xs font-semibold text-emerald-700 dark:text-emerald-300 whitespace-nowrap">
                          {monthLabel}
                        </td>

                        <td className="px-3 py-3 whitespace-nowrap">
                          {rec.status === 'verified' ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                              <CheckCircle2 className="w-3 h-3" />
                              {tr('सत्यापित', 'تصدیق شدہ', 'Verified')}
                            </span>
                          ) : rec.status === 'pending_verification' || rec.status === 'pending' ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                              <Clock className="w-3 h-3" />
                              {tr('लंबित', 'زیر التواء', 'Pending')}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
                              <AlertCircle className="w-3 h-3" />
                              {tr('अस्वीकृत', 'مسترد', 'Rejected')}
                            </span>
                          )}
                        </td>

                        <td className="px-3 py-3 text-xs font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {dateStr}
                        </td>

                        <td className="px-3 py-3 text-xs font-mono text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {rec.utrNumber || rec.transactionId || '—'}
                        </td>

                        <td className="px-3 py-3 text-right whitespace-nowrap">
                          <span className="font-extrabold font-mono text-sm text-emerald-600 dark:text-emerald-400">
                            ₹{Number(rec.amountINR || 0).toLocaleString('en-IN')}
                          </span>
                        </td>

                        <td className="px-3 py-3 text-right whitespace-nowrap">
                          {rec.status === 'verified' ? (
                            <button
                              onClick={() => {
                                try {
                                  downloadDonationPaymentSlip(rec as Donation);
                                } catch (err) {
                                  window.alert(err instanceof Error ? err.message : 'Could not open payment slip.');
                                }
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer transition-all shadow-sm"
                              style={{
                                background: 'linear-gradient(135deg, var(--mfct-gold) 0%, #d4af37 100%)',
                                color: 'var(--mfct-dark-green)',
                              }}
                            >
                              <Download className="w-3.5 h-3.5" />
                              {tr('पर्ची', 'پرچی', 'Slip')}
                            </button>
                          ) : (
                            <span className="text-[10px] text-slate-400">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
              <div className="flex items-center gap-2">
                <span>
                  {tr('दिखा रहे हैं', 'دکھا رہے ہیں', 'Showing')}{' '}
                  {(safePage - 1) * pageSize + 1}–{Math.min(safePage * pageSize, filteredRecords.length)}{' '}
                  {tr('में से', 'از', 'of')} {filteredRecords.length}
                </span>
                <select
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setPage(1);
                  }}
                  className="px-2 py-1 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                >
                  {[10, 20, 50].map((s) => (
                    <option key={s} value={s}>
                      {s} / page
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-1">
                <button
                  disabled={safePage <= 1}
                  onClick={() => setPage(1)}
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronsLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <span className="px-2 font-bold text-slate-700 dark:text-slate-200">
                  {safePage} / {totalPages}
                </span>
                <button
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
                <button
                  disabled={safePage >= totalPages}
                  onClick={() => setPage(totalPages)}
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronsRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
