import React, { useEffect, useMemo, useState, useCallback } from 'react';
import { AccountDetails, Donation, FemaleFamilyMember, MemberBankDetails, MemberNominee, User, UserRole } from '../../types';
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
  Plus,
  X,
  CreditCard,
  QrCode,
  Copy,
  Check,
  Upload,
  Eye,
  Phone,
  Mail,
  MapPin,
  ShieldCheck,
  XCircle,
  AlertTriangle,
} from 'lucide-react';
import { DarkListSkeleton } from '../../components/Skeletons';
import {
  createMonthlyPayment,
  getMonthlyPayments,
  MonthlyPaymentRecord,
  updateMonthlyPaymentStatus,
} from '../../services/monthlyPaymentService';
import { getAccountDetails } from '../../services/adminService';
import { getFemaleFamilyMembers, getMemberBankDetails, getMemberNominees } from '../../services/memberService';
import { getUsers } from '../../services/userService';
import { uploadImage } from '../../lib/storage';
import {
  openWebRazorpayCheckout,
  RazorpayCheckoutError,
} from '../../lib/razorpayClient';
import { useLanguage } from '../../context/LanguageContext';
import { downloadDonationPaymentSlip } from '../../lib/donationPaymentSlip';
import {
  FEMALE_MONTHLY_FEE_INR,
  PRIMARY_MONTHLY_FEE_INR,
  formatBillingMonthLabel,
  getBillingMonthKey,
  getDonationBillingMonth,
  isMonthlyOptedIn,
  parseMonthlyBreakdown,
} from '../../lib/monthlyPaymentUtils';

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
  const [adminStatusFilter, setAdminStatusFilter] = useState<'all' | 'paid' | 'pending' | 'unpaid'>('all');
  const [selectedAdminMonth, setSelectedAdminMonth] = useState(() => getBillingMonthKey());
  const [allUsers, setAllUsers] = useState<User[]>([]);
  const [allFemaleMembers, setAllFemaleMembers] = useState<FemaleFamilyMember[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Manual Monthly Payment Modal state
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [accountDetails, setAccountDetails] = useState<AccountDetails | null>(null);
  const [femaleMembers, setFemaleMembers] = useState<FemaleFamilyMember[]>([]);
  const [payMemberType, setPayMemberType] = useState<'primary' | 'secondary'>('primary');
  const [selectedFemaleId, setSelectedFemaleId] = useState('');
  const [payAmount, setPayAmount] = useState(String(PRIMARY_MONTHLY_FEE_INR));
  const [payBillingMonth, setPayBillingMonth] = useState(() => getBillingMonthKey());
  const [payMethod, setPayMethod] = useState<'Razorpay' | 'UPI' | 'Bank Transfer'>('Razorpay');
  const [payUtr, setPayUtr] = useState('');
  const [payScreenshotFile, setPayScreenshotFile] = useState<File | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [submittingPay, setSubmittingPay] = useState(false);
  const [payError, setPayError] = useState('');
  const [paySuccess, setPaySuccess] = useState('');

  // Admin View Details Modal state
  interface MemberDetailsTarget {
    memberType: 'primary' | 'secondary';
    userId?: string;
    femaleMemberId?: string;
    fallbackName: string;
    user?: User | null;
    femaleMember?: FemaleFamilyMember | null;
    primaryUser?: User | null;
  }
  const [detailsTarget, setDetailsTarget] = useState<MemberDetailsTarget | null>(null);
  const [detailsExtraRecords, setDetailsExtraRecords] = useState<MonthlyPaymentRecord[]>([]);
  const [detailsNominees, setDetailsNominees] = useState<MemberNominee[]>([]);
  const [detailsBankAccounts, setDetailsBankAccounts] = useState<MemberBankDetails[]>([]);
  const [loadingDetailsRecords, setLoadingDetailsRecords] = useState(false);

  // Admin Verify / Reject / Screenshot Preview state
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);
  const [verifyTarget, setVerifyTarget] = useState<MonthlyPaymentRecord | null>(null);
  const [rejectTarget, setRejectTarget] = useState<MonthlyPaymentRecord | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [previewScreenshotUrl, setPreviewScreenshotUrl] = useState<string | null>(null);

  const loadMonthlyPayments = useCallback(async () => {
    try {
      setLoading(true);
      const [data, usersList, femaleList] = await Promise.all([
        getMonthlyPayments(
          isAdminViewer ? { limit: 300 } : { userId: activeUser.id, limit: 200 }
        ),
        isAdminViewer ? getUsers().catch(() => []) : Promise.resolve([]),
        isAdminViewer ? getFemaleFamilyMembers().catch(() => []) : Promise.resolve([]),
      ]);
      setRecords(data);
      if (isAdminViewer) {
        setAllUsers(usersList || []);
        setAllFemaleMembers(femaleList || []);
      }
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

  useEffect(() => {
    getAccountDetails()
      .then((list) => {
        if (list && list.length > 0) setAccountDetails(list[0]);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!activeUser?.id) return;
    getFemaleFamilyMembers(activeUser.id)
      .then((list) => {
        setFemaleMembers(list || []);
        if (list && list.length > 0) {
          setSelectedFemaleId((prev) => prev || list[0].id);
        }
      })
      .catch(() => {});
  }, [activeUser?.id]);

  const openManualPayModal = () => {
    setPayMemberType('primary');
    setPayAmount(String(PRIMARY_MONTHLY_FEE_INR));
    setPayBillingMonth(getBillingMonthKey());
    setPayMethod('Razorpay');
    setPayUtr('');
    setPayScreenshotFile(null);
    setPayError('');
    setPaySuccess('');
    setPayModalOpen(true);
  };

  const handleCopy = (val: string, key: string) => {
    if (!val) return;
    navigator.clipboard?.writeText(val);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const handleSubmitManualPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setPayError('');
    setPaySuccess('');

    const numericAmount = Number(payAmount);
    if (!numericAmount || numericAmount <= 0) {
      setPayError(tr('कृपया मान्य राशि दर्ज करें।', 'براہ کرم درست رقم درج کریں۔', 'Please enter a valid amount.'));
      return;
    }

    if (payMethod !== 'Razorpay') {
      if (!payUtr.trim()) {
        setPayError(tr('कृपया UTR / ट्रांजैक्शन नंबर दर्ज करें।', 'براہ کرم UTR / ٹرانزیکشن نمبر درج کریں۔', 'Please enter UTR / Transaction reference number.'));
        return;
      }
      if (!payScreenshotFile) {
        setPayError(tr('कृपया भुगतान स्क्रीनशॉट अपलोड करें।', 'براہ کرم ادائیگی کا اسکرین شاٹ اپلوڈ کریں۔', 'Please upload payment screenshot.'));
        return;
      }
    }

    const selectedFemale =
      payMemberType === 'secondary'
        ? femaleMembers.find((f) => f.id === selectedFemaleId)
        : undefined;

    if (payMemberType === 'secondary' && femaleMembers.length > 0 && !selectedFemale) {
      setPayError(tr('कृपया महिला परिवार सदस्य चुनें।', 'براہ کرم خاتون خاندانی رکن منتخب کریں۔', 'Please select a female family member.'));
      return;
    }

    setSubmittingPay(true);
    try {
      const donorName = activeUser?.name || 'MFCT Member';
      const billingMonth = payBillingMonth.trim() || getBillingMonthKey();

      if (payMethod === 'Razorpay') {
        const proof = await openWebRazorpayCheckout({
          amountINR: numericAmount,
          purpose: 'donation',
          description: `Monthly Fee (${billingMonth}) - ${
            payMemberType === 'secondary' ? (selectedFemale?.name || 'Female Member') : donorName
          }`.slice(0, 100),
          notes: {
            paymentType: payMemberType === 'secondary' ? 'female_monthly' : 'member_monthly',
            billingMonth,
            donorName,
          },
          prefill: {
            name: donorName,
            email: activeUser?.email || '',
            contact: activeUser?.phone || '',
          },
        });

        await createMonthlyPayment({
          userId: activeUser?.id,
          donorId: activeUser?.id,
          donorName,
          donorRole: activeUser?.role || 'member',
          donorAvatar: payMemberType === 'secondary' ? (selectedFemale?.photo_url || activeUser?.avatar) : activeUser?.avatar,
          memberType: payMemberType,
          paymentType: payMemberType === 'secondary' ? 'female_monthly' : 'member_monthly',
          femaleMemberId: selectedFemale?.id,
          femaleMemberName: selectedFemale?.name,
          amountINR: numericAmount,
          billingMonth,
          paymentMethod: 'Razorpay',
          transactionId: proof.paymentId,
          razorpayPaymentId: proof.paymentId,
          communityName: activeUser?.communityName || 'Mohammad Faeem Charitable Trust (MFCT)',
          district: activeUser?.district,
          status: 'verified',
        });

        window.dispatchEvent(new Event('mfct:donations-updated'));
        await loadMonthlyPayments();
        setPaySuccess(
          tr(
            'आपका मासिक भुगतान Razorpay के माध्यम से सफलतापूर्वक सत्यापित हो गया है।',
            'آپ کی ماہانہ ادائیگی Razorpay کے ذریعے کامیابی سے تصدیق ہو گئی ہے۔',
            'Your monthly payment has been verified via Razorpay.'
          )
        );
        setTimeout(() => {
          setPayModalOpen(false);
          setPaySuccess('');
        }, 1200);
        return;
      }

      const uploadedUrl = await uploadImage('receipts', payScreenshotFile!);

      await createMonthlyPayment({
        userId: activeUser?.id,
        donorId: activeUser?.id,
        donorName,
        donorRole: activeUser?.role || 'member',
        donorAvatar: payMemberType === 'secondary' ? (selectedFemale?.photo_url || activeUser?.avatar) : activeUser?.avatar,
        memberType: payMemberType,
        paymentType: payMemberType === 'secondary' ? 'female_monthly' : 'member_monthly',
        femaleMemberId: selectedFemale?.id,
        femaleMemberName: selectedFemale?.name,
        amountINR: numericAmount,
        billingMonth,
        paymentMethod: payMethod,
        utrNumber: payUtr.trim(),
        paymentScreenshotUrl: uploadedUrl,
        communityName: activeUser?.communityName || 'Mohammad Faeem Charitable Trust (MFCT)',
        district: activeUser?.district,
        status: 'pending_verification',
      });

      window.dispatchEvent(new Event('mfct:donations-updated'));
      await loadMonthlyPayments();
      setPaySuccess(
        tr(
          'आपका मैनुअल मासिक भुगतान सत्यापन के लिए सबमिट कर दिया गया है।',
          'آپ کی ماہانہ ادائیگی تصدیق کے لیے جمع کر دی گئی ہے۔',
          'Your manual monthly payment has been submitted for verification.'
        )
      );
      setTimeout(() => {
        setPayModalOpen(false);
        setPaySuccess('');
      }, 1200);
    } catch (err: any) {
      if (err instanceof RazorpayCheckoutError && err.code === 'CANCELLED') {
        return;
      }
      setPayError(err?.message || tr('भुगतान सबमिट करने में समस्या आई।', 'ادائیگی جمع کرنے میں خرابی آئی۔', 'Failed to submit monthly payment.'));
    } finally {
      setSubmittingPay(false);
    }
  };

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

  const adminBaseRecords = useMemo(() => {
    if (!isAdminViewer) return records;
    const m = selectedAdminMonth.trim();
    if (!m) return records;
    return records.filter((rec) => getDonationBillingMonth(rec as Donation) === m);
  }, [isAdminViewer, records, selectedAdminMonth]);

  const totalAmount = useMemo(
    () => adminBaseRecords.reduce((sum, r) => sum + Number(r.amountINR || 0), 0),
    [adminBaseRecords]
  );
  const primaryTotal = useMemo(
    () =>
      adminBaseRecords
        .filter((r) => r.memberType === 'primary')
        .reduce((sum, r) => sum + Number(r.amountINR || 0), 0),
    [adminBaseRecords]
  );
  const secondaryTotal = useMemo(
    () =>
      adminBaseRecords
        .filter((r) => r.memberType === 'secondary')
        .reduce((sum, r) => sum + Number(r.amountINR || 0), 0),
    [adminBaseRecords]
  );
  const verifiedCount = useMemo(
    () => adminBaseRecords.filter((r) => r.status === 'verified').length,
    [adminBaseRecords]
  );

  const primaryCount = useMemo(
    () => adminBaseRecords.filter((r) => r.memberType === 'primary').length,
    [adminBaseRecords]
  );
  const secondaryCount = useMemo(
    () => adminBaseRecords.filter((r) => r.memberType === 'secondary').length,
    [adminBaseRecords]
  );

  const adminFilteredRecords = useMemo(() => {
    if (!isAdminViewer) return filteredRecords;
    const q = searchQuery.trim().toLowerCase();
    return adminBaseRecords.filter((rec) => {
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
  }, [isAdminViewer, filteredRecords, adminBaseRecords, memberFilter, searchQuery]);

  const monthRecordsAll = useMemo(() => {
    const m = selectedAdminMonth.trim();
    return records.filter((rec) => {
      if (rec.status === 'rejected') return false;
      if (!m) return true;
      return getDonationBillingMonth(rec as Donation) === m;
    });
  }, [records, selectedAdminMonth]);

  const monthVerifiedRecordsAll = useMemo(
    () => monthRecordsAll.filter((rec) => rec.status === 'verified'),
    [monthRecordsAll]
  );

  const monthPaidRecords = useMemo(() => {
    return adminFilteredRecords.filter((rec) => rec.status === 'verified');
  }, [adminFilteredRecords]);

  const allUnpaidMembers = useMemo(() => {
    if (!isAdminViewer) return [];
    const q = searchQuery.trim().toLowerCase();
    const paidPrimaryIds = new Set<string>();
    const paidFemaleIds = new Set<string>();

    for (const r of monthRecordsAll) {
      const breakdown = parseMonthlyBreakdown(r.monthlyBreakdown ?? r.monthly_breakdown);
      if (breakdown && breakdown.length > 0) {
        for (const b of breakdown) {
          if (b.targetType === 'primary' && (r.userId || r.donorId)) {
            paidPrimaryIds.add(r.userId || r.donorId || '');
          } else if (b.targetType === 'female' && b.targetId) {
            paidFemaleIds.add(b.targetId);
          }
        }
        continue;
      }
      if (r.memberType === 'secondary') {
        const fIds = (r.femaleMemberId || r.female_member_id || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        for (const fid of fIds) paidFemaleIds.add(fid);
      } else {
        const uid = r.userId || r.donorId || '';
        if (uid) paidPrimaryIds.add(uid);
      }
    }

    const list: {
      id: string;
      rawId: string;
      primaryUserId?: string;
      name: string;
      memberType: 'primary' | 'secondary';
      subtitle: string;
      phone: string;
      amount: number;
    }[] = [];

    for (const u of allUsers) {
      if (u.status === 'rejected' || !isMonthlyOptedIn(u.monthly_payment ?? u.monthlyPayment)) continue;
      if (!paidPrimaryIds.has(u.id)) {
        const item = {
          id: `u_${u.id}`,
          rawId: u.id,
          name: u.name || 'Member',
          memberType: 'primary' as const,
          subtitle: u.district || u.city || tr('प्राथमिक सदस्य', 'پرائمری ممبر', 'Primary Member'),
          phone: u.phone || '',
          amount: PRIMARY_MONTHLY_FEE_INR,
        };
        if (!q || item.name.toLowerCase().includes(q) || item.phone.includes(q) || item.subtitle.toLowerCase().includes(q)) {
          list.push(item);
        }
      }
    }

    for (const f of allFemaleMembers) {
      if (f.status === 'rejected' || !isMonthlyOptedIn(f.monthly_payment)) continue;
      if (!paidFemaleIds.has(f.id)) {
        const item = {
          id: `f_${f.id}`,
          rawId: f.id,
          primaryUserId: f.user_id,
          name: f.name || 'Female Member',
          memberType: 'secondary' as const,
          subtitle: f.relation || tr('महिला सदस्य', 'خاتون رکن', 'Female Member'),
          phone: f.phone || '',
          amount: FEMALE_MONTHLY_FEE_INR,
        };
        if (!q || item.name.toLowerCase().includes(q) || item.phone.includes(q) || item.subtitle.toLowerCase().includes(q)) {
          list.push(item);
        }
      }
    }

    return list;
  }, [isAdminViewer, monthRecordsAll, searchQuery, allUsers, allFemaleMembers, tr]);

  const unpaidMembers = useMemo(() => {
    if (memberFilter === 'primary') return allUnpaidMembers.filter((m) => m.memberType === 'primary');
    if (memberFilter === 'secondary') return allUnpaidMembers.filter((m) => m.memberType === 'secondary');
    return allUnpaidMembers;
  }, [allUnpaidMembers, memberFilter]);

  const pendingRecordsAll = useMemo(
    () =>
      adminBaseRecords.filter(
        (r) => r.status === 'pending_verification' || (r.status as string) === 'pending'
      ),
    [adminBaseRecords]
  );

  const pendingRecords = useMemo(
    () =>
      adminFilteredRecords.filter(
        (r) => r.status === 'pending_verification' || (r.status as string) === 'pending'
      ),
    [adminFilteredRecords]
  );

  const memberTabCounts = useMemo(() => {
    if (isAdminViewer && adminStatusFilter === 'unpaid') {
      return {
        all: allUnpaidMembers.length,
        primary: allUnpaidMembers.filter((m) => m.memberType === 'primary').length,
        secondary: allUnpaidMembers.filter((m) => m.memberType === 'secondary').length,
      };
    }
    if (isAdminViewer && adminStatusFilter === 'paid') {
      return {
        all: monthVerifiedRecordsAll.length,
        primary: monthVerifiedRecordsAll.filter((r) => r.memberType !== 'secondary').length,
        secondary: monthVerifiedRecordsAll.filter((r) => r.memberType === 'secondary').length,
      };
    }
    if (isAdminViewer && adminStatusFilter === 'pending') {
      return {
        all: pendingRecordsAll.length,
        primary: pendingRecordsAll.filter((r) => r.memberType !== 'secondary').length,
        secondary: pendingRecordsAll.filter((r) => r.memberType === 'secondary').length,
      };
    }
    if (isAdminViewer) {
      return {
        all: adminBaseRecords.length,
        primary: adminBaseRecords.filter((r) => r.memberType !== 'secondary').length,
        secondary: adminBaseRecords.filter((r) => r.memberType === 'secondary').length,
      };
    }
    return {
      all: records.length,
      primary: primaryCount,
      secondary: secondaryCount,
    };
  }, [isAdminViewer, adminStatusFilter, allUnpaidMembers, monthVerifiedRecordsAll, pendingRecordsAll, adminBaseRecords, records.length, primaryCount, secondaryCount]);

  const activeRecordsSource =
    isAdminViewer && adminStatusFilter === 'paid'
      ? monthPaidRecords
      : isAdminViewer && adminStatusFilter === 'pending'
        ? pendingRecords
        : isAdminViewer
          ? adminFilteredRecords
          : filteredRecords;
  const activeTotalCount =
    isAdminViewer && adminStatusFilter === 'unpaid'
      ? unpaidMembers.length
      : activeRecordsSource.length;
  const totalPages = Math.max(1, Math.ceil(activeTotalCount / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedRecords = useMemo(
    () => activeRecordsSource.slice((safePage - 1) * pageSize, safePage * pageSize),
    [activeRecordsSource, safePage, pageSize]
  );
  const paginatedUnpaid = useMemo(
    () => unpaidMembers.slice((safePage - 1) * pageSize, safePage * pageSize),
    [unpaidMembers, safePage, pageSize]
  );

  const handleVerifyPayment = (rec: MonthlyPaymentRecord) => {
    if (!isAdminViewer || actionLoadingId) return;
    setVerifyTarget(rec);
  };

  const handleConfirmVerify = async () => {
    if (!isAdminViewer || !verifyTarget || actionLoadingId) return;
    try {
      setActionLoadingId(verifyTarget.id);
      await updateMonthlyPaymentStatus(verifyTarget.id, 'verified');
      setVerifyTarget(null);
      window.dispatchEvent(new Event('mfct:donations-updated'));
      await loadMonthlyPayments();
    } catch (err: any) {
      window.alert(err?.message || 'Failed to verify payment.');
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleConfirmReject = async () => {
    if (!isAdminViewer || !rejectTarget || actionLoadingId) return;
    try {
      setActionLoadingId(rejectTarget.id);
      await updateMonthlyPaymentStatus(
        rejectTarget.id,
        'rejected',
        rejectReason.trim() || undefined
      );
      setRejectTarget(null);
      setRejectReason('');
      window.dispatchEvent(new Event('mfct:donations-updated'));
      await loadMonthlyPayments();
    } catch (err: any) {
      window.alert(err?.message || 'Failed to reject payment.');
    } finally {
      setActionLoadingId(null);
    }
  };

  const openMemberDetails = useCallback(
    async (opts: {
      memberType: 'primary' | 'secondary';
      userId?: string;
      femaleMemberId?: string;
      fallbackName: string;
    }) => {
      const cleanUserId = opts.userId && opts.userId !== 'anonymous' ? opts.userId : undefined;
      const cleanFemaleId = opts.femaleMemberId || undefined;

      const femaleMember =
        opts.memberType === 'secondary' && cleanFemaleId
          ? allFemaleMembers.find((f) => f.id === cleanFemaleId) || null
          : null;

      const resolvedPrimaryId = cleanUserId || femaleMember?.user_id;
      const primaryUser = resolvedPrimaryId
        ? allUsers.find((u) => u.id === resolvedPrimaryId) || null
        : null;

      setDetailsExtraRecords([]);
      setDetailsNominees([]);
      setDetailsBankAccounts([]);
      setDetailsTarget({
        memberType: opts.memberType,
        userId: resolvedPrimaryId,
        femaleMemberId: cleanFemaleId,
        fallbackName: opts.fallbackName,
        user: opts.memberType === 'primary' ? primaryUser : null,
        femaleMember,
        primaryUser,
      });

      if (resolvedPrimaryId) {
        try {
          setLoadingDetailsRecords(true);
          const [fetched, nominees, bankAccounts] = await Promise.all([
            getMonthlyPayments({ userId: resolvedPrimaryId, limit: 200 }).catch(() => []),
            getMemberNominees(resolvedPrimaryId).catch(() => []),
            getMemberBankDetails(resolvedPrimaryId).catch(() => []),
          ]);
          setDetailsExtraRecords(fetched || []);
          setDetailsNominees(nominees || []);
          setDetailsBankAccounts(bankAccounts || []);
        } catch {
          // Ignore; falls back to already-loaded records
        } finally {
          setLoadingDetailsRecords(false);
        }
      }
    },
    [allUsers, allFemaleMembers]
  );

  const detailsPayments = useMemo(() => {
    if (!detailsTarget) return [];
    const byId = new Map<string, MonthlyPaymentRecord>();
    for (const r of records) byId.set(r.id, r);
    for (const r of detailsExtraRecords) byId.set(r.id, r);
    const merged = Array.from(byId.values());

    const filtered = merged.filter((r) => {
      if (detailsTarget.memberType === 'secondary') {
        const fid = r.femaleMemberId || r.female_member_id;
        if (detailsTarget.femaleMemberId && fid) {
          return fid === detailsTarget.femaleMemberId;
        }
        return (
          r.memberType === 'secondary' &&
          (r.femaleMemberName || '').trim().toLowerCase() ===
            detailsTarget.fallbackName.trim().toLowerCase()
        );
      }

      const uid = r.userId || r.donorId;
      if (detailsTarget.userId && uid && uid !== 'anonymous') {
        return uid === detailsTarget.userId;
      }
      return (
        (r.donorName || '').trim().toLowerCase() ===
        detailsTarget.fallbackName.trim().toLowerCase()
      );
    });

    return filtered.sort((a, b) => {
      const ta = new Date(a.created_at || a.date || 0).getTime() || 0;
      const tb = new Date(b.created_at || b.date || 0).getTime() || 0;
      return tb - ta;
    });
  }, [detailsTarget, records, detailsExtraRecords]);

  const detailsLinkedFemales = useMemo(() => {
    if (!detailsTarget || detailsTarget.memberType !== 'primary' || !detailsTarget.userId) {
      return [];
    }
    return allFemaleMembers.filter((f) => f.user_id === detailsTarget.userId);
  }, [detailsTarget, allFemaleMembers]);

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

        <div className="z-10 flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={openManualPayModal}
            className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-white text-emerald-900 font-extrabold text-sm shadow-lg hover:bg-emerald-50 transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            {tr('मैनुअल भुगतान करें', 'مینوئل ادائیگی کریں', 'Pay Monthly Payment')}
          </button>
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
            {adminBaseRecords.length} {tr('रिकॉर्ड', 'ریکارڈ', 'records')}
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

      {/* Admin Paid / Unpaid Filter Bar */}
      {isAdminViewer && (
        <div className="rounded-2xl p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'all', label: tr('सभी रिकॉर्ड', 'تمام ریکارڈ', 'All Records'), count: adminFilteredRecords.length },
                { id: 'paid', label: tr('भुगतान किया (Paid)', 'ادائیگی کی (Paid)', 'Paid'), count: monthPaidRecords.length },
                { id: 'pending', label: tr('लंबित (Pending)', 'زیر التواء (Pending)', 'Pending'), count: pendingRecords.length },
                { id: 'unpaid', label: tr('भुगतान बाकी (Unpaid)', 'ادائیگی باقی (Unpaid)', 'Unpaid'), count: unpaidMembers.length },
              ] as const
            ).map((tab) => {
              const active = adminStatusFilter === tab.id;
              const activeCls =
                tab.id === 'paid'
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : tab.id === 'pending'
                    ? 'bg-amber-600 text-white border-amber-600'
                    : tab.id === 'unpaid'
                      ? 'bg-rose-600 text-white border-rose-600'
                      : 'bg-slate-800 text-white border-slate-800 dark:bg-emerald-700 dark:border-emerald-700';
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setAdminStatusFilter(tab.id);
                    setPage(1);
                  }}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-extrabold border transition-all cursor-pointer ${
                    active
                      ? activeCls
                      : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span className={`px-1.5 py-0.5 rounded-full text-[10px] ${active ? 'bg-white/20 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'}`}>
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-[11px] font-bold text-slate-700 dark:text-slate-200">
              <span className="text-emerald-600 dark:text-emerald-400">
                {monthPaidRecords.length} {tr('भुगतान पूर्ण', 'ادائیگی مکمل', 'Paid')}
              </span>
              <span className="text-slate-400">•</span>
              <span className="text-rose-600 dark:text-rose-400">
                {unpaidMembers.length} {tr('बाकी', 'باقی', 'Remaining')}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                {tr('माह:', 'مہینہ:', 'Month:')}
              </span>
              <input
                type="month"
                value={selectedAdminMonth}
                onChange={(e) => {
                  setSelectedAdminMonth(e.target.value);
                  setPage(1);
                }}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-emerald-600"
              />
            </div>
          </div>
        </div>
      )}

      {/* Filters & Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: 'all', label: tr('सभी', 'تمام', 'All'), count: memberTabCounts.all, icon: Users },
              { id: 'primary', label: tr('प्राथमिक सदस्य', 'پرائمری ممبر', 'Primary Member'), count: memberTabCounts.primary, icon: UserIcon },
              { id: 'secondary', label: tr('द्वितीयक सदस्य', 'سیکنڈری ممبر', 'Secondary Member'), count: memberTabCounts.secondary, icon: Heart },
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
        ) : isAdminViewer && adminStatusFilter === 'unpaid' ? (
          unpaidMembers.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
              <p className="font-bold text-slate-700 dark:text-slate-200">
                {tr('इस माह सभी सदस्यों ने भुगतान कर दिया है!', 'اس ماہ تمام اراکین نے ادائیگی کر دی ہے!', 'All members have paid for this month!')}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-200 dark:border-slate-800">
                    <th className="px-4 py-3 font-bold">{tr('सदस्य', 'رکن', 'Member')}</th>
                    <th className="px-3 py-3 font-bold">{tr('प्रकार', 'قسم', 'Type')}</th>
                    <th className="px-3 py-3 font-bold">{tr('जिला / संबंध', 'ضلع / رشتہ', 'District / Relation')}</th>
                    <th className="px-3 py-3 font-bold">{tr('फ़ोन', 'فون', 'Phone')}</th>
                    <th className="px-3 py-3 font-bold">{tr('स्थिति', 'حیثیت', 'Status')}</th>
                    <th className="px-3 py-3 font-bold text-right">{tr('देय राशि', 'واجب الادا', 'Due Amount')}</th>
                    <th className="px-3 py-3 font-bold text-right">{tr('कार्रवाई', 'کارروائی', 'Actions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {paginatedUnpaid.map((m) => (
                    <tr key={m.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-bold text-slate-900 dark:text-white">{m.name}</td>
                      <td className="px-3 py-3">
                        <span className={`inline-flex px-2 py-0.5 rounded-md text-[10px] font-bold ${m.memberType === 'secondary' ? 'bg-pink-100 text-pink-700 dark:bg-pink-950/60 dark:text-pink-300' : 'bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'}`}>
                          {m.memberType === 'secondary' ? tr('महिला सदस्य', 'خاتون رکن', 'Female Member') : tr('प्राथमिक', 'پرائمری', 'Primary')}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-slate-600 dark:text-slate-300 text-xs">{m.subtitle}</td>
                      <td className="px-3 py-3 font-mono text-xs text-slate-600 dark:text-slate-300">{m.phone || '—'}</td>
                      <td className="px-3 py-3">
                        <span className="inline-flex px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                          {tr('भुगतान बाकी', 'ادائیگی باقی', 'Unpaid')}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-right font-extrabold font-mono text-rose-600 dark:text-rose-400">
                        ₹{m.amount}
                      </td>
                      <td className="px-3 py-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() =>
                            openMemberDetails({
                              memberType: m.memberType,
                              userId: m.memberType === 'primary' ? m.rawId : m.primaryUserId,
                              femaleMemberId: m.memberType === 'secondary' ? m.rawId : undefined,
                              fallbackName: m.name,
                            })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 dark:bg-sky-950/40 dark:hover:bg-sky-900/50 dark:text-sky-300 dark:border-sky-800 cursor-pointer transition-all"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          {tr('विवरण देखें', 'تفصیلات دیکھیں', 'View Details')}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : activeRecordsSource.length === 0 ? (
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
                    <th className="px-3 py-3 text-right">
                      {isAdminViewer ? tr('कार्रवाई', 'کارروائی', 'Actions') : tr('पर्ची', 'پرچی', 'Slip')}
                    </th>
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

                        <td className="px-3 py-3 min-w-[190px]">
                          {(() => {
                            const displayName = isSecondary && rec.femaleMemberName ? rec.femaleMemberName : rec.donorName;
                            const recUserId = rec.userId || rec.user_id || rec.donorId;
                            const matchedFemale = isSecondary
                              ? allFemaleMembers.find((f) => f.id === (rec.femaleMemberId || rec.female_member_id))
                              : undefined;
                            const matchedUser = recUserId
                              ? allUsers.find((u) => u.id === recUserId)
                              : undefined;
                            const avatarSrc =
                              rec.donorAvatar ||
                              (isSecondary ? matchedFemale?.photo_url : matchedUser?.avatar) ||
                              matchedUser?.avatar;
                            const fallbackUrl = `https://ui-avatars.com/api/?name=${encodeURIComponent(displayName || 'M')}&background=random`;

                            return (
                              <div className="flex items-center gap-2.5">
                                <img
                                  src={avatarSrc && !avatarSrc.startsWith('file://') ? avatarSrc : fallbackUrl}
                                  alt=""
                                  onError={(e) => {
                                    (e.currentTarget as HTMLImageElement).src = fallbackUrl;
                                  }}
                                  className="w-8 h-8 rounded-full object-cover ring-1 ring-slate-200 dark:ring-slate-700 shrink-0"
                                />
                                <div className="min-w-0">
                                  <p className="text-xs font-bold text-slate-900 dark:text-white truncate max-w-[210px]">
                                    {displayName}
                                  </p>
                                  <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate max-w-[210px]">
                                    {isSecondary ? `${tr('प्राथमिक:', 'پرائمری:', 'Primary:')} ${rec.donorName}` : rec.campaignTitle}
                                  </p>
                                </div>
                              </div>
                            );
                          })()}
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
                            <div>
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
                                <AlertCircle className="w-3 h-3" />
                                {tr('अस्वीकृत', 'مسترد', 'Rejected')}
                              </span>
                              {rec.rejection_reason && (
                                <p className="text-[10px] text-rose-600 dark:text-rose-400 mt-0.5 max-w-[140px] truncate" title={rec.rejection_reason}>
                                  {rec.rejection_reason}
                                </p>
                              )}
                            </div>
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
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {isAdminViewer && rec.paymentScreenshotUrl && (
                              <button
                                type="button"
                                onClick={() => setPreviewScreenshotUrl(rec.paymentScreenshotUrl || null)}
                                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-200 dark:border-slate-700 cursor-pointer transition-all"
                                title={tr('स्क्रीनशॉट देखें', 'اسکرین شاٹ دیکھیں', 'View Proof')}
                              >
                                <Eye className="w-3.5 h-3.5" />
                                {tr('रसीद', 'تصویر', 'Proof')}
                              </button>
                            )}
                            {isAdminViewer && (rec.status === 'pending_verification' || (rec.status as string) === 'pending') && (
                              <>
                                <button
                                  type="button"
                                  disabled={actionLoadingId === rec.id}
                                  onClick={() => handleVerifyPayment(rec)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer transition-all disabled:opacity-50"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  {tr('सत्यापित करें', 'تصدیق کریں', 'Verify')}
                                </button>
                                <button
                                  type="button"
                                  disabled={actionLoadingId === rec.id}
                                  onClick={() => {
                                    setRejectTarget(rec);
                                    setRejectReason('');
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-rose-600 hover:bg-rose-700 text-white cursor-pointer transition-all disabled:opacity-50"
                                >
                                  <XCircle className="w-3.5 h-3.5" />
                                  {tr('अस्वीकार', 'مسترد', 'Reject')}
                                </button>
                              </>
                            )}
                            {isAdminViewer && (
                              <button
                                type="button"
                                onClick={() =>
                                  openMemberDetails({
                                    memberType: isSecondary ? 'secondary' : 'primary',
                                    userId: rec.userId || rec.donorId,
                                    femaleMemberId: rec.femaleMemberId || rec.female_member_id,
                                    fallbackName:
                                      isSecondary && rec.femaleMemberName
                                        ? rec.femaleMemberName
                                        : rec.donorName,
                                  })
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 dark:bg-sky-950/40 dark:hover:bg-sky-900/50 dark:text-sky-300 dark:border-sky-800 cursor-pointer transition-all"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                {tr('विवरण देखें', 'تفصیلات دیکھیں', 'View Details')}
                              </button>
                            )}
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
                            ) : !isAdminViewer ? (
                              <span className="text-[10px] text-slate-400">—</span>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}

        {/* Pagination Footer (All Records, Paid & Unpaid) */}
        {!loading && activeTotalCount > 0 && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
              <div className="flex items-center gap-2">
                <span>
                  {tr('दिखा रहे हैं', 'دکھا رہے ہیں', 'Showing')}{' '}
                  {(safePage - 1) * pageSize + 1}–{Math.min(safePage * pageSize, activeTotalCount)}{' '}
                  {tr('में से', 'از', 'of')} {activeTotalCount}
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
        )}
      </div>

      {/* Manual Monthly Payment Modal */}
      {payModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 sticky top-0 bg-white dark:bg-slate-900 z-10">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-950 flex items-center justify-center text-emerald-600">
                  <CreditCard className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900 dark:text-white">
                    {tr('मैनुअल मासिक भुगतान', 'مینوئل ماہانہ ادائیگی', 'Manual Monthly Payment')}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {tr('UPI या बैंक ट्रांसफर से शुल्क जमा करें', 'UPI یا بینک ٹرانسفر سے ادائیگی کریں', 'Pay monthly fee via UPI or Bank Transfer')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPayModalOpen(false)}
                className="p-2 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitManualPayment} className="p-6 space-y-4">
              {payError && (
                <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs font-bold text-red-700 dark:text-red-300">
                  {payError}
                </div>
              )}
              {paySuccess && (
                <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                  {paySuccess}
                </div>
              )}

              {/* Member Type */}
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                  {tr('सदस्य प्रकार चुनें', 'ممبر کی قسم منتخب کریں', 'Select Member Type')}
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setPayMemberType('primary');
                      setPayAmount(String(PRIMARY_MONTHLY_FEE_INR));
                    }}
                    className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                      payMemberType === 'primary'
                        ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/50'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800'
                    }`}
                  >
                    <div className={`text-xs font-extrabold ${payMemberType === 'primary' ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-800 dark:text-slate-100'}`}>
                      {tr('प्राथमिक सदस्य', 'پرائمری ممبر', 'Primary Member')}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      ₹{PRIMARY_MONTHLY_FEE_INR} / {tr('माह', 'ماہ', 'mo')}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setPayMemberType('secondary');
                      setPayAmount(String(FEMALE_MONTHLY_FEE_INR));
                    }}
                    className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                      payMemberType === 'secondary'
                        ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/50'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800'
                    }`}
                  >
                    <div className={`text-xs font-extrabold ${payMemberType === 'secondary' ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-800 dark:text-slate-100'}`}>
                      {tr('महिला परिवार सदस्य', 'خاتون رکن', 'Female Member')}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      ₹{FEMALE_MONTHLY_FEE_INR} / {tr('माह', 'ماہ', 'mo')}
                    </div>
                  </button>
                </div>
              </div>

              {/* Female Member Selector */}
              {payMemberType === 'secondary' && (
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                    {tr('महिला सदस्य चुनें', 'خاتون رکن منتخب کریں', 'Select Female Member')}
                  </label>
                  {femaleMembers.length === 0 ? (
                    <p className="text-xs text-amber-600 dark:text-amber-400">
                      {tr('कोई महिला सदस्य पंजीकृत नहीं है', 'کوئی خاتون رکن رجسٹرڈ نہیں ہے', 'No female family member registered yet')}
                    </p>
                  ) : (
                    <select
                      value={selectedFemaleId}
                      onChange={(e) => setSelectedFemaleId(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm font-semibold text-slate-900 dark:text-white outline-none focus:border-emerald-600"
                    >
                      {femaleMembers.map((fm) => (
                        <option key={fm.id} value={fm.id}>
                          {fm.name} ({fm.relation})
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}

              {/* Amount & Month */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                    {tr('राशि (₹) *', 'رقم (₹) *', 'Amount (₹) *')}
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2.5 text-sm font-bold text-slate-900 dark:text-white outline-none focus:border-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                    {tr('माह (YYYY-MM)', 'مہینہ (YYYY-MM)', 'Month (YYYY-MM)')}
                  </label>
                  <input
                    type="month"
                    value={payBillingMonth}
                    onChange={(e) => setPayBillingMonth(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2.5 text-sm font-bold text-slate-900 dark:text-white outline-none focus:border-emerald-600"
                  />
                </div>
              </div>

              {/* Payment Method */}
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                  {tr('भुगतान माध्यम', 'ادائیگی کا طریقہ', 'Payment Method')}
                </label>
                <div className="grid grid-cols-3 gap-2.5">
                  {(['Razorpay', 'UPI', 'Bank Transfer'] as const).map((method) => {
                    const active = payMethod === method;
                    return (
                      <button
                        key={method}
                        type="button"
                        onClick={() => setPayMethod(method)}
                        className={`flex items-center justify-center gap-1.5 rounded-xl border py-2.5 px-2 text-xs font-extrabold cursor-pointer ${
                          active
                            ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {method === 'UPI' ? <QrCode className="w-4 h-4" /> : <CreditCard className="w-4 h-4" />}
                        <span className="truncate">{method}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {payMethod === 'Razorpay' ? (
                <div className="rounded-2xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/30 p-4">
                  <p className="text-xs font-extrabold text-emerald-800 dark:text-emerald-300">
                    {tr('तुरंत ऑनलाइन भुगतान (Razorpay)', 'فوری آن لائن ادائیگی (Razorpay)', 'Instant Online Payment (Razorpay)')}
                  </p>
                  <p className="text-[11px] text-emerald-700/80 dark:text-emerald-400/80 mt-1 leading-relaxed">
                    {tr(
                      'UPI, डेबिट/क्रेडिट कार्ड या नेटबैंकिंग से तुरंत भुगतान करें। भुगतान होते ही रसीद स्वतः सत्यापित हो जाएगी।',
                      'UPI، کارڈ یا نیٹ بینکنگ سے فوری ادائیگی کریں۔ ادائیگی کے فوراً بعد رسید تصدیق ہو جائے گی۔',
                      'Pay securely via UPI, Cards, or NetBanking. Your monthly payment is verified automatically.'
                    )}
                  </p>
                </div>
              ) : (
                <>
                  {/* NGO Account Details */}
                  {accountDetails && (
                    payMethod === 'UPI' ? (
                      <div
                        className="p-6 text-white rounded-3xl text-center space-y-4 shadow-xl"
                        style={{
                          background: 'linear-gradient(135deg, var(--mfct-dark-green) 0%, #0d2017 100%)',
                          border: '1px solid rgba(200,168,75,0.3)',
                        }}
                      >
                        <div className="rounded-3xl overflow-hidden shadow-2xl border-4 border-white w-[200px] sm:w-[230px] aspect-square bg-white mx-auto relative flex items-center justify-center">
                          {accountDetails.qr_code_url ? (
                            <img
                              src={accountDetails.qr_code_url}
                              alt="QR Code"
                              className="w-full h-full object-cover scale-[1.46] pointer-events-none select-none"
                              style={{ objectPosition: 'center 50%' }}
                            />
                          ) : (
                            <p className="text-center text-xs font-medium text-slate-600 px-3">
                              {tr('QR कोड उपलब्ध नहीं है', 'QR کوڈ دستیاب نہیں ہے', 'QR code is not available')}
                            </p>
                          )}
                        </div>
                        {accountDetails.upi_id && accountDetails.upi_id.trim().toUpperCase() !== 'N/A' && (
                          <button
                            type="button"
                            onClick={() => handleCopy(accountDetails.upi_id || '', 'upi')}
                            className="inline-flex items-center gap-2 px-4 py-1.5 rounded-xl bg-white/10 border border-white/20 text-xs font-bold text-amber-200 cursor-pointer hover:bg-white/15"
                          >
                            <span className="font-mono">UPI: {accountDetails.upi_id}</span>
                            {copiedKey === 'upi' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-amber-200" />}
                          </button>
                        )}
                        <p className="text-[11px]" style={{ color: 'rgba(255,255,255,0.75)' }}>
                          {tr(
                            'Google Pay, PhonePe, Paytm या BHIM UPI द्वारा स्कैन करें',
                            'Google Pay, PhonePe, Paytm یا BHIM ایپ سے اسکین کریں',
                            'Scan using Google Pay, PhonePe, Paytm, or BHIM UPI'
                          )}
                        </p>
                      </div>
                    ) : (
                    <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 p-4 space-y-2">
                        <div className="space-y-1.5 text-xs">
                          {accountDetails.account_holder_name && (
                            <p className="font-bold text-slate-800 dark:text-slate-100">{accountDetails.account_holder_name}</p>
                          )}
                          {accountDetails.bank_name && (
                            <p className="text-slate-600 dark:text-slate-300">
                              {accountDetails.bank_name} {accountDetails.branch_name ? `(${accountDetails.branch_name})` : ''}
                            </p>
                          )}
                          {accountDetails.account_number && (
                            <button
                              type="button"
                              onClick={() => handleCopy(accountDetails.account_number || '', 'acc')}
                              className="w-full flex items-center justify-between px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono font-bold text-slate-800 dark:text-slate-200 cursor-pointer"
                            >
                              <span>A/C: {accountDetails.account_number}</span>
                              {copiedKey === 'acc' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5 text-slate-400" />}
                            </button>
                          )}
                          {accountDetails.ifsc_code && (
                            <button
                              type="button"
                              onClick={() => handleCopy(accountDetails.ifsc_code || '', 'ifsc')}
                              className="w-full flex items-center justify-between px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono font-bold text-slate-800 dark:text-slate-200 cursor-pointer"
                            >
                              <span>IFSC: {accountDetails.ifsc_code}</span>
                              {copiedKey === 'ifsc' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5 text-slate-400" />}
                            </button>
                          )}
                        </div>
                    </div>
                    )
                  )}

                  {/* UTR Number */}
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                      {tr('UTR / ट्रांजैक्शन नंबर *', 'UTR / ٹرانزیکشن نمبر *', 'UTR / Transaction Reference *')}
                    </label>
                    <input
                      type="text"
                      required
                      value={payUtr}
                      onChange={(e) => setPayUtr(e.target.value)}
                      placeholder={tr('उदा. 412345678901', 'مثال: 412345678901', 'e.g. 412345678901')}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2.5 text-sm font-medium text-slate-900 dark:text-white outline-none focus:border-emerald-600"
                    />
                  </div>

                  {/* Screenshot Upload */}
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                      {tr('भुगतान स्क्रीनशॉट *', 'ادائیگی کا اسکرین شاٹ *', 'Payment Screenshot *')}
                    </label>
                    <label className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-emerald-500/60 bg-emerald-50/40 dark:bg-emerald-950/20 p-4 cursor-pointer hover:bg-emerald-50 dark:hover:bg-emerald-950/30 transition-all">
                      <Upload className="w-6 h-6 text-emerald-600 mb-1.5" />
                      <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
                        {payScreenshotFile
                          ? payScreenshotFile.name
                          : tr('स्क्रीनशॉट चुनें', 'اسکرین شاٹ منتخب کریں', 'Select Payment Screenshot')}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => setPayScreenshotFile(e.target.files?.[0] || null)}
                      />
                    </label>
                  </div>
                </>
              )}

              <button
                type="submit"
                disabled={submittingPay}
                className="w-full py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm shadow-md disabled:opacity-50 transition-all cursor-pointer"
              >
                {submittingPay
                  ? tr('सबमिट हो रहा है...', 'جمع ہو رہا ہے...', 'Submitting...')
                  : payMethod === 'Razorpay'
                    ? tr(`Razorpay से ₹${payAmount || 0} भुगतान करें`, `Razorpay سے ₹${payAmount || 0} ادا کریں`, `Pay ₹${payAmount || 0} with Razorpay`)
                    : tr('मासिक भुगतान सबमिट करें', 'ماہانہ ادائیگی جمع کریں', 'Submit Monthly Payment')}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Admin Member & Payment Details Modal */}
      {detailsTarget && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-2xl overflow-hidden flex flex-col shadow-2xl my-8 max-h-[90vh]">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/70 dark:bg-slate-950/60">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-sky-100 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                  <Eye className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-black text-slate-900 dark:text-white text-base truncate">
                      {detailsTarget.memberType === 'secondary'
                        ? detailsTarget.femaleMember?.name || detailsTarget.fallbackName
                        : detailsTarget.user?.name || detailsTarget.fallbackName}
                    </h3>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                        detailsTarget.memberType === 'secondary'
                          ? 'bg-pink-50 text-pink-700 border-pink-200 dark:bg-pink-950/40 dark:text-pink-300 dark:border-pink-800'
                          : 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800'
                      }`}
                    >
                      {detailsTarget.memberType === 'secondary'
                        ? tr('द्वितीयक सदस्य', 'سیکنڈری ممبر', 'Secondary Member')
                        : tr('प्राथमिक सदस्य', 'پرائمری ممبر', 'Primary Member')}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono truncate">
                    {detailsTarget.memberType === 'secondary'
                      ? `${tr('संबंध:', 'رشتہ:', 'Relation:')} ${detailsTarget.femaleMember?.relation || '—'}${
                          detailsTarget.primaryUser?.name
                            ? ` • ${tr('प्राथमिक:', 'پرائمری:', 'Primary:')} ${detailsTarget.primaryUser.name}`
                            : ''
                        }`
                      : `ID: ${detailsTarget.user?.membershipId || detailsTarget.userId || '—'}`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDetailsTarget(null)}
                className="cursor-pointer p-1.5 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 transition-colors shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 space-y-5 overflow-y-auto text-xs">
              {/* Member Profile & Details */}
              {(() => {
                const u = detailsTarget.user;
                const f = detailsTarget.femaleMember;
                const p = detailsTarget.primaryUser;
                const isSec = detailsTarget.memberType === 'secondary';
                const avatarSrc = isSec ? f?.photo_url : u?.avatar;
                const displayName = (isSec ? f?.name : u?.name) || detailsTarget.fallbackName;
                const statusVal = (isSec ? f?.status : u?.status) || '—';
                const monthlyOpted = isSec
                  ? isMonthlyOptedIn(f?.monthly_payment)
                  : isMonthlyOptedIn(u?.monthly_payment ?? u?.monthlyPayment);
                const autopayStatus = isSec
                  ? f?.autopay_status
                  : u?.autopay_status || u?.autopayStatus;

                return (
                  <div className="space-y-4">
                    <div className="flex items-center gap-4 p-4 rounded-2xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800">
                      <img
                        src={
                          avatarSrc && !avatarSrc.startsWith('file://')
                            ? avatarSrc
                            : `https://ui-avatars.com/api/?name=${encodeURIComponent(displayName)}&background=random`
                        }
                        alt=""
                        onError={(e) => {
                          (e.currentTarget as HTMLImageElement).src = `https://ui-avatars.com/api/?name=${encodeURIComponent(displayName)}&background=random`;
                        }}
                        className="w-14 h-14 rounded-2xl object-cover ring-2 ring-emerald-500/30 shrink-0"
                      />
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="font-extrabold text-slate-900 dark:text-white text-sm">
                            {displayName}
                          </h4>
                          {u?.isVerified && !isSec && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400 text-[10px] font-bold">
                              <ShieldCheck className="w-3 h-3" />
                              {tr('सत्यापित', 'تصدیق شدہ', 'Verified')}
                            </span>
                          )}
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                              statusVal === 'approved'
                                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                                : statusVal === 'rejected' || statusVal === 'reject'
                                  ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300'
                                  : 'bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300'
                            }`}
                          >
                            {statusVal}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1.5 text-[10px]">
                          <span
                            className={`px-2 py-0.5 rounded font-bold ${
                              monthlyOpted
                                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                                : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                            }`}
                          >
                            {tr('मासिक प्लान:', 'ماہانہ پلان:', 'Monthly Plan:')}{' '}
                            {monthlyOpted ? tr('सक्रिय', 'فعال', 'Active') : tr('नहीं', 'نہیں', 'No')}
                          </span>
                          {autopayStatus && (
                            <span className="px-2 py-0.5 rounded font-bold bg-indigo-100 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300">
                              Autopay: {autopayStatus}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Details Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/50 border border-slate-200/70 dark:border-slate-800">
                        <span className="text-[10px] font-bold text-slate-400 uppercase block mb-1">
                          {tr('फ़ोन नंबर', 'فون نمبر', 'Phone')}
                        </span>
                        <div className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-200 font-mono">
                          <Phone className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          <span>{(isSec ? f?.phone : u?.phone) || '—'}</span>
                        </div>
                      </div>

                      {isSec ? (
                        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/50 border border-slate-200/70 dark:border-slate-800">
                          <span className="text-[10px] font-bold text-slate-400 uppercase block mb-1">
                            {tr('उम्र / जन्म तिथि', 'عمر / تاریخ پیدائش', 'Age / DOB')}
                          </span>
                          <p className="font-semibold text-slate-800 dark:text-slate-200">
                            {f?.age ? `${f.age} yrs` : '—'}
                            {f?.date_of_birth ? ` (${f.date_of_birth})` : ''}
                          </p>
                        </div>
                      ) : (
                        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/50 border border-slate-200/70 dark:border-slate-800">
                          <span className="text-[10px] font-bold text-slate-400 uppercase block mb-1">
                            {tr('ईमेल', 'ای میل', 'Email')}
                          </span>
                          <div className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-200 truncate">
                            <Mail className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            <span className="truncate">{u?.email || '—'}</span>
                          </div>
                        </div>
                      )}

                      <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/50 border border-slate-200/70 dark:border-slate-800">
                        <span className="text-[10px] font-bold text-slate-400 uppercase block mb-1">
                          {isSec
                            ? tr('प्राथमिक सदस्य', 'پرائمری ممبر', 'Primary Member')
                            : tr('पिता का नाम', 'والد کا نام', "Father's Name")}
                        </span>
                        <p className="font-semibold text-slate-800 dark:text-slate-200">
                          {isSec
                            ? p
                              ? `${p.name}${p.phone ? ` (${p.phone})` : ''}`
                              : '—'
                            : u?.fatherName || u?.father_name || '—'}
                        </p>
                      </div>

                      <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/50 border border-slate-200/70 dark:border-slate-800">
                        <span className="text-[10px] font-bold text-slate-400 uppercase block mb-1">
                          {tr('जिला / शहर व राज्य', 'ضلع / شہر اور ریاست', 'District / City & State')}
                        </span>
                        <div className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-200">
                          <MapPin className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          <span>
                            {[
                              isSec ? p?.district : u?.district,
                              isSec ? p?.city : u?.city,
                              isSec ? p?.state : u?.state,
                            ]
                              .filter(Boolean)
                              .join(', ') || '—'}
                          </span>
                        </div>
                      </div>

                      <div className="sm:col-span-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-950/50 border border-slate-200/70 dark:border-slate-800">
                        <span className="text-[10px] font-bold text-slate-400 uppercase block mb-1">
                          {tr('पूरा पता', 'مکمل پتہ', 'Full Address')}
                        </span>
                        <p className="font-semibold text-slate-800 dark:text-slate-200">
                          {(isSec ? f?.address || p?.address : u?.address) || '—'}
                          {!isSec && (u?.pincode || u?.pin_code)
                            ? ` • PIN: ${u.pincode || u.pin_code}`
                            : ''}
                        </p>
                        {!isSec && u && (u.houseNo || u.house_no || u.villageTown || u.village_town || u.postOffice || u.post_office || u.block || u.tehsil) && (
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                            {[
                              (u.houseNo || u.house_no) ? `${tr('मकान नं.', 'مکان نمبر', 'House No')}: ${u.houseNo || u.house_no}` : '',
                              (u.villageTown || u.village_town) ? `${tr('गाँव/कस्बा', 'گاؤں/قصبہ', 'Village/Town')}: ${u.villageTown || u.village_town}` : '',
                              (u.postOffice || u.post_office) ? `${tr('डाकघर', 'ڈاکخانہ', 'Post Office')}: ${u.postOffice || u.post_office}` : '',
                              u.block ? `${tr('ब्लॉक', 'بلاک', 'Block')}: ${u.block}` : '',
                              u.tehsil ? `${tr('तहसील', 'تحصیل', 'Tehsil')}: ${u.tehsil}` : '',
                            ]
                              .filter(Boolean)
                              .join(' • ')}
                          </p>
                        )}
                      </div>

                      {/* Aadhaar Details Section */}
                      {(() => {
                        const aadhaarNum = isSec ? f?.aadhaar_number : undefined;
                        const aadhaarFront = isSec ? f?.aadhaar_front_url : u?.aadhaarFrontUrl;
                        const aadhaarBack = isSec ? f?.aadhaar_back_url : u?.aadhaarBackUrl;
                        const extraDoc = !isSec ? u?.documentUrl : undefined;
                        return (
                          <div className="sm:col-span-2 p-3.5 rounded-2xl bg-amber-50/50 dark:bg-amber-950/20 border border-amber-200/70 dark:border-amber-800/40 space-y-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-[10px] font-extrabold text-amber-800 dark:text-amber-300 uppercase">
                                {tr('आधार व दस्तावेज़ विवरण (Aadhaar & Documents)', 'آدھار اور دستاویزات کی تفصیلات', 'Aadhaar & Document Details')}
                              </span>
                              {aadhaarNum && (
                                <span className="font-mono font-bold text-xs px-2.5 py-0.5 rounded-lg bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800 text-slate-800 dark:text-slate-100">
                                  {tr('आधार नं.:', 'آدھار نمبر:', 'Aadhaar No:')} {aadhaarNum}
                                </span>
                              )}
                            </div>

                            {aadhaarFront || aadhaarBack || extraDoc ? (
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                                {aadhaarFront && (
                                  <a
                                    href={aadhaarFront}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="block rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:opacity-90 transition-opacity"
                                  >
                                    <img src={aadhaarFront} alt="Aadhaar Front" className="w-full h-24 object-cover" />
                                    <div className="px-2 py-1 text-[10px] font-bold text-center text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800">
                                      {tr('आधार फ्रंट', 'آدھار فرنٹ', 'Aadhaar Front')}
                                    </div>
                                  </a>
                                )}
                                {aadhaarBack && (
                                  <a
                                    href={aadhaarBack}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="block rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:opacity-90 transition-opacity"
                                  >
                                    <img src={aadhaarBack} alt="Aadhaar Back" className="w-full h-24 object-cover" />
                                    <div className="px-2 py-1 text-[10px] font-bold text-center text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800">
                                      {tr('आधार बैक', 'آدھار بیک', 'Aadhaar Back')}
                                    </div>
                                  </a>
                                )}
                                {extraDoc && (
                                  <a
                                    href={extraDoc}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="block rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:opacity-90 transition-opacity"
                                  >
                                    <img src={extraDoc} alt="Document" className="w-full h-24 object-cover" />
                                    <div className="px-2 py-1 text-[10px] font-bold text-center text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800">
                                      {tr('दस्तावेज़', 'دستاویز', 'Document')}
                                    </div>
                                  </a>
                                )}
                              </div>
                            ) : (
                              <p className="text-[11px] text-slate-400 italic">
                                {tr('कोई आधार फोटो अपलोड नहीं है', 'کوئی آدھار تصویر اپ لوڈ نہیں ہے', 'No Aadhaar photo uploaded')}
                              </p>
                            )}
                          </div>
                        );
                      })()}

                      {/* Registration / Membership Payment & Community Info */}
                      {(() => {
                        const regFee = isSec ? f?.fee_amount : u?.membershipFee;
                        const regMethod = isSec ? f?.payment_method : u?.paymentMethod;
                        const regUtr = isSec ? f?.payment_utr : u?.paymentUtr;
                        const regShot = isSec ? f?.payment_screenshot_url : u?.paymentScreenshotUrl;
                        const rejReason = isSec ? f?.rejection_reason : (u?.rejection_reason || u?.rejectionReason);

                        return (
                          <div className="sm:col-span-2 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950/50 border border-slate-200/70 dark:border-slate-800 space-y-2">
                            <span className="text-[10px] font-extrabold text-slate-500 dark:text-slate-400 uppercase block">
                              {tr('पंजीकरण व अन्य विवरण', 'رجسٹریشن اور دیگر تفصیلات', 'Registration & Other Details')}
                            </span>
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px]">
                              {!isSec && u?.communityName && (
                                <div>
                                  <span className="text-slate-400 block text-[10px]">{tr('समुदाय', 'کمیونٹی', 'Community')}</span>
                                  <span className="font-semibold text-slate-800 dark:text-slate-200">{u.communityName}</span>
                                </div>
                              )}
                              {!isSec && u?.religion && (
                                <div>
                                  <span className="text-slate-400 block text-[10px]">{tr('धर्म', 'مذہب', 'Religion')}</span>
                                  <span className="font-semibold text-slate-800 dark:text-slate-200">{u.religion}</span>
                                </div>
                              )}
                              {!isSec && (u?.helpType || u?.help_type) && (
                                <div>
                                  <span className="text-slate-400 block text-[10px]">{tr('सहायता प्रकार', 'مدد کی قسم', 'Help Type')}</span>
                                  <span className="font-semibold text-slate-800 dark:text-slate-200">{u.helpType || u.help_type}</span>
                                </div>
                              )}
                              {regFee !== undefined && regFee !== null && (
                                <div>
                                  <span className="text-slate-400 block text-[10px]">{tr('पंजीकरण शुल्क', 'رجسٹریشن فیس', 'Registration Fee')}</span>
                                  <span className="font-bold text-emerald-600 dark:text-emerald-400">₹{regFee}</span>
                                </div>
                              )}
                              {regMethod && (
                                <div>
                                  <span className="text-slate-400 block text-[10px]">{tr('भुगतान माध्यम', 'ادائیگی کا طریقہ', 'Payment Method')}</span>
                                  <span className="font-semibold text-slate-800 dark:text-slate-200">{regMethod}</span>
                                </div>
                              )}
                              {regUtr && (
                                <div>
                                  <span className="text-slate-400 block text-[10px]">{tr('पंजीकरण UTR', 'رجسٹریشن UTR', 'Registration UTR')}</span>
                                  <span className="font-mono font-bold text-slate-800 dark:text-slate-200">{regUtr}</span>
                                </div>
                              )}
                            </div>
                            {regShot && (
                              <a
                                href={regShot}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 text-[11px] font-bold text-sky-600 dark:text-sky-400 hover:underline mt-1"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                {tr('पंजीकरण भुगतान स्क्रीनशॉट देखें', 'رجسٹریشن ادائیگی اسکرین شاٹ دیکھیں', 'View Registration Payment Screenshot')}
                              </a>
                            )}
                            {rejReason && (
                              <p className="text-[11px] text-rose-600 dark:text-rose-400 font-semibold">
                                {tr('अस्वीकृति कारण:', 'مسترد کرنے کی وجہ:', 'Rejection Reason:')} {rejReason}
                              </p>
                            )}
                          </div>
                        );
                      })()}

                      {!isSec && u && (
                        <div className="sm:col-span-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-950/50 border border-slate-200/70 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <span className="text-[10px] font-bold text-slate-400 uppercase block">
                              {tr('भूमिका व शामिल तिथि', 'کردار اور شمولیت کی تاریخ', 'Role & Join Date')}
                            </span>
                            <p className="font-semibold text-slate-800 dark:text-slate-200 mt-0.5">
                              {u.role?.toUpperCase()}
                              {u.districtRole || u.district_role
                                ? ` (${u.districtRole || u.district_role})`
                                : ''}
                              {' • '}
                              {u.joinDate
                                ? new Date(u.joinDate).toLocaleDateString('en-IN', {
                                    day: '2-digit',
                                    month: 'short',
                                    year: 'numeric',
                                  })
                                : '—'}
                            </p>
                          </div>
                          {detailsLinkedFemales.length > 0 && (
                            <span className="px-2.5 py-1 rounded-lg bg-pink-50 dark:bg-pink-950/40 text-pink-700 dark:text-pink-300 font-bold text-[11px] border border-pink-200 dark:border-pink-800">
                              {tr('जुड़े महिला सदस्य:', 'منسلک خواتین اراکین:', 'Linked Female Members:')}{' '}
                              {detailsLinkedFemales.map((fm) => fm.name).join(', ')}
                            </span>
                          )}
                        </div>
                      )}

                      {/* Nominee & Bank Details */}
                      {detailsNominees.length > 0 && (
                        <div className="sm:col-span-2 p-3.5 rounded-2xl bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200/60 dark:border-emerald-800/40 space-y-2">
                          <span className="text-[10px] font-extrabold text-emerald-800 dark:text-emerald-300 uppercase block">
                            {tr('नॉमिनी विवरण (Nominee)', 'نامزد کی تفصیلات', 'Nominee Details')}
                          </span>
                          <div className="space-y-1.5">
                            {detailsNominees.map((nom) => (
                              <div key={nom.id} className="bg-white dark:bg-slate-900 p-2.5 rounded-xl border border-emerald-100 dark:border-emerald-900 flex flex-wrap items-center justify-between gap-2">
                                <div>
                                  <p className="font-bold text-slate-900 dark:text-white">
                                    {nom.nominee_name} ({nom.relation})
                                  </p>
                                  <p className="text-[11px] text-slate-500 font-mono">
                                    Ph: {nom.phone} • Share: {nom.share_percentage || 100}%
                                  </p>
                                </div>
                                {nom.aadhaar_number && (
                                  <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                                    Aadhaar: {nom.aadhaar_number}
                                  </span>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {detailsBankAccounts.length > 0 && (
                        <div className="sm:col-span-2 p-3.5 rounded-2xl bg-teal-50/50 dark:bg-teal-950/20 border border-teal-200/60 dark:border-teal-800/40 space-y-2">
                          <span className="text-[10px] font-extrabold text-teal-800 dark:text-teal-300 uppercase block">
                            {tr('बैंक खाता विवरण (Bank Details)', 'بینک کی تفصیلات', 'Bank Account Details')}
                          </span>
                          <div className="space-y-1.5">
                            {detailsBankAccounts.map((b) => (
                              <div key={b.id} className="bg-white dark:bg-slate-900 p-2.5 rounded-xl border border-teal-100 dark:border-teal-900 flex flex-wrap items-center justify-between gap-2">
                                <div>
                                  <p className="font-bold text-slate-900 dark:text-white uppercase">
                                    {b.bank_name}
                                  </p>
                                  <p className="text-[11px] text-slate-500 font-mono">
                                    A/C: {b.account_number} • IFSC: {b.ifsc_code}
                                  </p>
                                </div>
                                <span className="font-bold text-[10px] px-2 py-0.5 rounded bg-teal-100 dark:bg-teal-950 text-teal-800 dark:text-teal-300">
                                  {b.account_holder_name}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}

              {/* All Monthly Payments Section */}
              <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="font-black text-slate-900 dark:text-white text-sm flex items-center gap-2">
                    <IndianRupee className="w-4 h-4 text-emerald-600" />
                    {tr('सभी मासिक भुगतान', 'تمام ماہانہ ادائیگیاں', 'All Monthly Payments')}
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                      {detailsPayments.length}
                    </span>
                  </h4>
                  {(() => {
                    const verifiedList = detailsPayments.filter((p) => p.status === 'verified');
                    const verifiedSum = verifiedList.reduce(
                      (acc, p) => acc + Number(p.amountINR || 0),
                      0
                    );
                    const pendingCount = detailsPayments.filter(
                      (p) => p.status === 'pending_verification' || p.status === 'pending'
                    ).length;
                    return (
                      <div className="flex items-center gap-2 text-[11px] font-bold">
                        <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                          {tr('कुल सत्यापित:', 'کل تصدیق شدہ:', 'Verified Total:')} ₹
                          {verifiedSum.toLocaleString('en-IN')} ({verifiedList.length})
                        </span>
                        {pendingCount > 0 && (
                          <span className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                            {tr('लंबित:', 'زیر التواء:', 'Pending:')} {pendingCount}
                          </span>
                        )}
                      </div>
                    );
                  })()}
                </div>

                {loadingDetailsRecords && detailsPayments.length === 0 ? (
                  <div className="p-6 text-center text-slate-400">
                    {tr('भुगतान लोड हो रहे हैं...', 'ادائیگیاں لوڈ ہو رہی ہیں...', 'Loading payments...')}
                  </div>
                ) : detailsPayments.length === 0 ? (
                  <div className="p-6 rounded-2xl bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800 text-center text-slate-500 dark:text-slate-400">
                    {tr(
                      'इस सदस्य का कोई मासिक भुगतान रिकॉर्ड नहीं मिला।',
                      'اس رکن کا کوئی ماہانہ ادائیگی ریکارڈ نہیں ملا۔',
                      'No monthly payment records found for this member.'
                    )}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {detailsPayments.map((p) => {
                      const mLabel = p.billingMonth
                        ? formatBillingMonthLabel(p.billingMonth, language)
                        : '—';
                      const dStr = p.date
                        ? (() => {
                            const d = new Date(p.date);
                            return isNaN(d.getTime())
                              ? p.date
                              : d.toLocaleDateString('en-IN', {
                                  day: '2-digit',
                                  month: 'short',
                                  year: 'numeric',
                                });
                          })()
                        : '—';
                      const isSecRow = p.memberType === 'secondary';
                      return (
                        <div
                          key={p.id}
                          className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                        >
                          <div className="space-y-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-bold text-emerald-700 dark:text-emerald-300">
                                {mLabel}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  isSecRow
                                    ? 'bg-pink-100 text-pink-700 dark:bg-pink-950/50 dark:text-pink-300'
                                    : 'bg-blue-100 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300'
                                }`}
                              >
                                {isSecRow
                                  ? `${tr('द्वितीयक', 'سیکنڈری', 'Secondary')}${p.femaleMemberName ? `: ${p.femaleMemberName}` : ''}`
                                  : tr('प्राथमिक', 'پرائمری', 'Primary')}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  p.status === 'verified'
                                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                                    : p.status === 'pending_verification' || p.status === 'pending'
                                      ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300'
                                      : 'bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300'
                                }`}
                              >
                                {p.status === 'verified'
                                  ? tr('सत्यापित', 'تصدیق شدہ', 'Verified')
                                  : p.status === 'pending_verification' || p.status === 'pending'
                                    ? tr('लंबित', 'زیر التواء', 'Pending')
                                    : tr('अस्वीकृत', 'مسترد', 'Rejected')}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono truncate">
                              {dStr} • {p.paymentMethod || 'UPI'} • UTR: {p.utrNumber || p.transactionId || '—'}
                            </p>
                          </div>

                          <div className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0">
                            <span className="font-extrabold font-mono text-sm text-emerald-600 dark:text-emerald-400">
                              ₹{Number(p.amountINR || 0).toLocaleString('en-IN')}
                            </span>
                            {p.paymentScreenshotUrl && (
                              <a
                                href={p.paymentScreenshotUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-bold bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-300 dark:hover:bg-slate-700"
                              >
                                <Eye className="w-3 h-3" />
                                {tr('रसीद', 'تصویر', 'Proof')}
                              </a>
                            )}
                            {p.status === 'verified' && (
                              <button
                                type="button"
                                onClick={() => {
                                  try {
                                    downloadDonationPaymentSlip(p as Donation);
                                  } catch (err) {
                                    window.alert(
                                      err instanceof Error ? err.message : 'Could not open payment slip.'
                                    );
                                  }
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer shadow-sm"
                                style={{
                                  background: 'linear-gradient(135deg, var(--mfct-gold) 0%, #d4af37 100%)',
                                  color: 'var(--mfct-dark-green)',
                                }}
                              >
                                <Download className="w-3.5 h-3.5" />
                                {tr('पर्ची', 'پرچی', 'Slip')}
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Verify Confirmation Modal (matching UTR Audit) */}
      {verifyTarget && (
        <div
          className="fixed inset-0 z-[105] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
          onClick={() => !actionLoadingId && setVerifyTarget(null)}
        >
          <div
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-sm shadow-2xl p-6 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-16 h-16 rounded-full bg-slate-50 dark:bg-slate-800 flex items-center justify-center mx-auto mb-4">
              <AlertTriangle className="w-8 h-8 text-amber-500" />
            </div>
            <h3 className="font-black text-slate-900 dark:text-white mb-2 text-lg">
              {tr('कार्रवाई की पुष्टि करें', 'عمل کی تصدیق کریں', 'Confirm Action')}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-2">
              {tr(
                'क्या आप वाकई इस भुगतान को सत्यापित करना चाहते हैं?',
                'کیا آپ واقعی اس ادائیگی کی تصدیق کرنا चाहते ہیں؟',
                'Are you sure you want to verify this payment?'
              )}
            </p>
            <p className="text-xs font-bold text-slate-800 dark:text-slate-200 mb-6">
              {verifyTarget.memberType === 'secondary' && verifyTarget.femaleMemberName
                ? verifyTarget.femaleMemberName
                : verifyTarget.donorName}{' '}
              • <span className="text-emerald-600 dark:text-emerald-400">₹{Number(verifyTarget.amountINR || 0).toLocaleString('en-IN')}</span>
              {verifyTarget.utrNumber ? ` • UTR: ${verifyTarget.utrNumber}` : ''}
            </p>
            <div className="flex gap-3 justify-center">
              <button
                type="button"
                onClick={() => setVerifyTarget(null)}
                disabled={Boolean(actionLoadingId)}
                className="cursor-pointer px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-xs hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors disabled:opacity-50"
              >
                {tr('रद्द करें', 'منسوخ کریں', 'Cancel')}
              </button>
              <button
                type="button"
                onClick={handleConfirmVerify}
                disabled={Boolean(actionLoadingId)}
                className="cursor-pointer px-6 py-2 rounded-xl text-white font-bold text-xs transition-colors flex items-center justify-center min-w-[120px] bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50"
              >
                {actionLoadingId === verifyTarget.id
                  ? tr('प्रक्रिया जारी है...', 'جاری ہے...', 'Processing...')
                  : tr('हाँ, सत्यापित करें', 'ہاں، تصدیق کریں', 'Yes, Verify')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reject Reason Modal */}
      {rejectTarget && (
        <div
          className="fixed inset-0 z-[105] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
          onClick={() => setRejectTarget(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                {tr('भुगतान अस्वीकार करें', 'ادائیگی مسترد کریں', 'Reject Monthly Payment')}
              </h3>
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {rejectTarget.donorName} • ₹{Number(rejectTarget.amountINR || 0).toLocaleString('en-IN')}
              {rejectTarget.utrNumber ? ` • UTR: ${rejectTarget.utrNumber}` : ''}
            </p>
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                {tr('अस्वीकृति का कारण (वैकल्पिक)', 'مسترد کرنے کی وجہ (اختیاری)', 'Rejection Reason (Optional)')}
              </label>
              <textarea
                rows={3}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder={tr('जैसे: UTR मेल नहीं खाया / अमान्य स्क्रीनशॉट...', 'مثلاً: UTR میچ نہیں ہوا / غلط اسکرین شاٹ...', 'e.g. UTR mismatch / unclear screenshot...')}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white outline-none focus:border-rose-500"
              />
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 cursor-pointer"
              >
                {tr('रद्द करें', 'منسوخ', 'Cancel')}
              </button>
              <button
                type="button"
                disabled={actionLoadingId === rejectTarget.id}
                onClick={handleConfirmReject}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white cursor-pointer disabled:opacity-50"
              >
                {actionLoadingId === rejectTarget.id
                  ? tr('प्रक्रिया जारी...', 'جاری ہے...', 'Rejecting...')
                  : tr('अस्वीकार करें', 'مسترد کریں', 'Confirm Reject')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Screenshot Preview Modal */}
      {previewScreenshotUrl && (
        <div
          className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
          onClick={() => setPreviewScreenshotUrl(null)}
        >
          <div className="relative max-w-2xl w-full max-h-[85vh] flex flex-col items-center" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setPreviewScreenshotUrl(null)}
              className="self-end mb-2 p-2 rounded-full bg-white/15 hover:bg-white/25 text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <img
              src={previewScreenshotUrl}
              alt="Payment Proof"
              className="max-h-[78vh] w-auto rounded-2xl border border-white/20 shadow-2xl object-contain bg-slate-900"
            />
          </div>
        </div>
      )}
    </div>
  );
};
