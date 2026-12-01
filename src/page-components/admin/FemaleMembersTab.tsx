'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { User, FemaleFamilyMember, AccountDetails, Donation } from '../../types';
import {
  getFemaleFamilyMembers,
  saveFemaleFamilyMember,
  updateFemaleFamilyMember,
  deleteFemaleFamilyMember,
} from '../../services/memberService';
import { getDonations } from '../../services/donationService';
import { getAccountDetails } from '../../services/adminService';
import { uploadImage } from '../../lib/storage';
import { useLanguage } from '../../context/LanguageContext';
import { MFCT_LOGO_BASE64 } from '../../lib/mfctLogoBase64';
import { FemaleMemberCardSkeleton } from '../../components/Skeletons';
import {
  FEMALE_MONTHLY_FEE_INR,
  formatBillingMonthLabel,
  formatShortDate,
  getBillingMonthKey,
  getFemaleMemberMonthlyStatus,
} from '../../lib/monthlyPaymentUtils';
import {
  isAutopayActiveStatus,
  openWebRazorpayCheckout,
  RazorpayCheckoutError,
  VerifiedWebRazorpayPayment,
} from '../../lib/razorpayClient';
import {
  disableFemaleMonthlyAutopay,
  enableFemaleMonthlyAutopay,
} from '../../lib/autopayClient';
import {
  Heart,
  UserCheck,
  ShieldCheck,
  Phone,
  Calendar,
  Hash,
  Zap,
  MapPin,
  UploadCloud,
  Edit2,
  Trash2,
  Plus,
  AlertCircle,
  X,
  Loader2,
  CheckCircle2,
  FileText,
  User as UserIcon,
  CreditCard,
  QrCode,
  Copy,
  Check,
  Printer,
  Sparkles,
  ExternalLink,
  Users,
  Camera,
  Eye,
  XCircle,
  Clock,
} from 'lucide-react';

interface FemaleMembersTabProps {
  activeUser: User;
  onOpenMonthlyPay?: (femaleMemberId: string) => void;
}

const FEMALE_RELATION_OPTIONS = [
  { value: 'Daughter', labelEn: 'Daughter', labelHi: 'बेटी', labelUr: 'دختر' },
  { value: 'Sister', labelEn: 'Sister', labelHi: 'बहन', labelUr: 'بہن' },
];

export const FemaleMembersTab: React.FC<FemaleMembersTabProps> = ({ activeUser, onOpenMonthlyPay }) => {
  const { language } = useLanguage();
  const [members, setMembers] = useState<FemaleFamilyMember[]>([]);
  const [donations, setDonations] = useState<Donation[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [modalOpen, setModalOpen] = useState<boolean>(false);
  const [editingMember, setEditingMember] = useState<FemaleFamilyMember | null>(null);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [toastMsg, setToastMsg] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const [modalError, setModalError] = useState<string>('');

  // Account details for QR & bank payment
  const [accountDetails, setAccountDetails] = useState<AccountDetails | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Form State
  const [name, setName] = useState('');
  const [relation, setRelation] = useState('Wife');
  const [phone, setPhone] = useState('');
  const [dob, setDob] = useState('');
  const [age, setAge] = useState('');
  const [aadhaarNumber, setAadhaarNumber] = useState('');
  const [address, setAddress] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [aadhaarFrontUrl, setAadhaarFrontUrl] = useState('');
  const [uploadingAadhaarFront, setUploadingAadhaarFront] = useState(false);
  const [aadhaarBackUrl, setAadhaarBackUrl] = useState('');
  const [uploadingAadhaarBack, setUploadingAadhaarBack] = useState(false);

  // Lightbox / Image Preview Modal
  const [previewImage, setPreviewImage] = useState<{ url: string; title: string } | null>(null);

  // Fee & Payment State (Fixed ₹50)
  const feeAmount = 50;
  const [monthlyPayment, setMonthlyPayment] = useState<'yes' | 'no'>('no');
  const [updatingMonthlyId, setUpdatingMonthlyId] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<'Razorpay' | 'UPI' | 'Bank Transfer'>('Razorpay');
  const [verifiedRazorpay, setVerifiedRazorpay] = useState<VerifiedWebRazorpayPayment | null>(null);
  const [paymentUtr, setPaymentUtr] = useState('');
  const [paymentScreenshotUrl, setPaymentScreenshotUrl] = useState('');
  const [uploadingScreenshot, setUploadingScreenshot] = useState(false);

  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Status update & Admin verification states
  const [updatingStatusId, setUpdatingStatusId] = useState<string | null>(null);
  const [rejectModalMember, setRejectModalMember] = useState<FemaleFamilyMember | null>(null);
  const [rejectionReasonInput, setRejectionReasonInput] = useState('');

  const isSuperOrExec = activeUser?.role === 'super_admin' || activeUser?.role === 'executive_admin';

  const tr = (hi: string, ur: string, en: string) => {
    if (language === 'hi') return hi;
    if (language === 'ur') return ur;
    return en;
  };

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToastMsg({ text, type });
    setTimeout(() => setToastMsg(null), 4000);
  };

  const copyToClipboard = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const loadData = useCallback(async () => {
    if (!activeUser?.id) return;
    setLoading(true);
    try {
      const superOrExec = activeUser.role === 'super_admin' || activeUser.role === 'executive_admin';
      // If super/exec admin, can view all, otherwise only their own
      const [data, donData] = await Promise.all([
        getFemaleFamilyMembers(superOrExec ? undefined : activeUser.id),
        getDonations(superOrExec ? undefined : activeUser.id, undefined, superOrExec ? 500 : 200).catch(() => []),
      ]);
      setMembers(data);
      setDonations(donData || []);
    } catch (err: any) {
      console.error('Error loading female family members:', err);
      showToast(err.message || 'Failed to load female members', 'error');
    } finally {
      setLoading(false);
    }
  }, [activeUser?.id, activeUser?.role]);

  useEffect(() => {
    loadData();
    getAccountDetails()
      .then((accs) => {
        if (accs && accs.length > 0) {
          setAccountDetails(accs[0]);
        }
      })
      .catch(console.error);
  }, [loadData]);

  useEffect(() => {
    const handleDonationsUpdated = () => {
      loadData();
    };
    window.addEventListener('mfct:donations-updated', handleDonationsUpdated);
    return () => {
      window.removeEventListener('mfct:donations-updated', handleDonationsUpdated);
    };
  }, [loadData]);

  const currentMonthKey = getBillingMonthKey();
  const currentMonthLabel = formatBillingMonthLabel(currentMonthKey, language);
  const monthlyStatusMap = useMemo(() => {
    const map = new Map<string, ReturnType<typeof getFemaleMemberMonthlyStatus>>();
    members.forEach((m) => {
      map.set(m.id, getFemaleMemberMonthlyStatus(m, donations));
    });
    return map;
  }, [members, donations]);

  const userOwnMembers = members.filter((m) => m.user_id === activeUser?.id);
  const isLimitReached = userOwnMembers.length >= 2;

  const openAddModal = () => {
    if (isLimitReached) {
      showToast(
        tr(
          'अधिकतम सीमा पूर्ण: आप केवल अधिकतम 2 महिला सदस्य (2 बेटी / 2 बहन / 1 बहन 1 बेटी) जोड़ सकते हैं।',
          'زیادہ سے زیادہ حد پوری: آپ صرف 2 خواتین ممبر (2 بیٹیاں / 2 بہنیں / 1 بہن 1 بیٹی) شامل کر سکتے ہیں۔',
          'Maximum limit reached: You can only add up to 2 female members (2 Daughters, 2 Sisters, or 1 Sister + 1 Daughter).'
        ),
        'error'
      );
      return;
    }
    setEditingMember(null);
    setName('');
    setRelation('Daughter');
    setPhone('');
    setDob('');
    setAge('');
    setAadhaarNumber('');
    setAddress(activeUser?.city || '');
    setPhotoUrl('');
    setAadhaarFrontUrl('');
    setAadhaarBackUrl('');
    setMonthlyPayment('no');
    setPaymentMethod('Razorpay');
    setVerifiedRazorpay(null);
    setPaymentUtr('');
    setPaymentScreenshotUrl('');
    setModalError('');
    setModalOpen(true);
  };

  const openEditModal = (member: FemaleFamilyMember) => {
    setEditingMember(member);
    setName(member.name || '');
    setRelation(member.relation || 'Daughter');
    setPhone(member.phone || '');
    setDob(member.date_of_birth || '');
    setAge(member.age ? String(member.age) : '');
    setAadhaarNumber(member.aadhaar_number || '');
    setAddress(member.address || '');
    setPhotoUrl(member.photo_url || '');
    setAadhaarFrontUrl(member.aadhaar_front_url || '');
    setAadhaarBackUrl(member.aadhaar_back_url || '');
    setMonthlyPayment(member.monthly_payment === 'yes' ? 'yes' : 'no');
    setPaymentMethod((member.payment_method as any) || 'UPI');
    setVerifiedRazorpay(null);
    setPaymentUtr(member.payment_utr || '');
    setPaymentScreenshotUrl(member.payment_screenshot_url || '');
    setModalError('');
    setModalOpen(true);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setModalError(tr('फोटो का आकार 5MB से कम होना चाहिए', 'تصویر کا سائز 5MB سے کم ہونا چاہیے', 'Photo must be under 5MB'));
      return;
    }
    setUploadingPhoto(true);
    setModalError('');
    try {
      const url = await uploadImage('users', file, `female_${Date.now()}_${file.name}`);
      setPhotoUrl(url);
    } catch (err: any) {
      setModalError(err.message || 'Failed to upload photo');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleAadhaarFrontUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 6 * 1024 * 1024) {
      setModalError(tr('दस्तावेज़ 6MB से कम होना चाहिए', 'دستاویز 6MB سے کم ہونا چاہیے', 'File must be under 6MB'));
      return;
    }
    setUploadingAadhaarFront(true);
    setModalError('');
    try {
      const url = await uploadImage('users', file, `female_aadhaar_front_${Date.now()}_${file.name}`);
      setAadhaarFrontUrl(url);
      showToast(tr('आधार कार्ड (सामने का भाग) अपलोड हो गया', 'آدھار کارڈ سامنے کا حصہ اپلوڈ ہو گیا', 'Aadhaar front image uploaded successfully'));
    } catch (err: any) {
      setModalError(err.message || 'Failed to upload Aadhaar front image');
    } finally {
      setUploadingAadhaarFront(false);
    }
  };

  const handleAadhaarBackUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 6 * 1024 * 1024) {
      setModalError(tr('दस्तावेज़ 6MB से कम होना चाहिए', 'دستاویز 6MB سے کم ہونا چاہیے', 'File must be under 6MB'));
      return;
    }
    setUploadingAadhaarBack(true);
    setModalError('');
    try {
      const url = await uploadImage('users', file, `female_aadhaar_back_${Date.now()}_${file.name}`);
      setAadhaarBackUrl(url);
      showToast(tr('आधार कार्ड (पीछे का भाग) अपलोड हो गया', 'آدھار کارڈ پیچھے کا حصہ اپلوڈ ہو گیا', 'Aadhaar back image uploaded successfully'));
    } catch (err: any) {
      setModalError(err.message || 'Failed to upload Aadhaar back image');
    } finally {
      setUploadingAadhaarBack(false);
    }
  };

  const handleScreenshotUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 6 * 1024 * 1024) {
      setModalError(tr('स्क्रीनशॉट 6MB से कम होना चाहिए', 'اسکرین شاٹ 6MB سے کم ہونا چاہیے', 'Receipt must be under 6MB'));
      return;
    }
    setUploadingScreenshot(true);
    setModalError('');
    try {
      const url = await uploadImage('receipts', file, `fee50_${Date.now()}_${file.name}`);
      setPaymentScreenshotUrl(url);
    } catch (err: any) {
      setModalError(err.message || 'Failed to upload payment screenshot');
    } finally {
      setUploadingScreenshot(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError('');

    if (!name.trim()) {
      setModalError(tr('कृपया महिला सदस्य का नाम दर्ज करें', 'براہ کرم خاتون کا نام درج کریں', 'Please enter member name'));
      return;
    }

    if (!relation.trim() || !['Daughter', 'Sister'].includes(relation.trim())) {
      setModalError(tr('कृपया मान्य संबंध (बेटी या बहन) चुनें', 'براہ کرم درست رشتہ (بیٹی یا بہن) منتخب کریں', 'Please select valid relation (Daughter or Sister)'));
      return;
    }

    if (!editingMember && isLimitReached) {
      setModalError(
        tr(
          'अधिकतम सीमा पूर्ण: आप केवल 2 महिला सदस्य (2 बेटी / 2 बहन / 1 बहन 1 बेटी) जोड़ सकते हैं।',
          'زیادہ سے زیادہ حد پوری: آپ صرف 2 خواتین ممبر (2 بیٹیاں / 2 بہنیں / 1 بہن 1 بیٹی) شامل کر سکتے ہیں۔',
          'Maximum limit reached: You can only add up to 2 female members (2 Daughters, 2 Sisters, or 1 Sister + 1 Daughter).'
        )
      );
      return;
    }

    // Require UTR & screenshot only for manual payment when adding new female member
    if (!editingMember && paymentMethod !== 'Razorpay' && !paymentUtr.trim()) {
      setModalError(
        tr('कृपया ₹50 पंजीकरण शुल्क का 12-अंकों का बैंक UTR नंबर दर्ज करें', 'براہ کرم ₹50 رجسٹریشن فیس کا 12 ہندسوں کا UTR نمبر درج کریں', 'Please enter 12-digit UTR number for the ₹50 registration fee')
      );
      return;
    }

    // Require payment screenshot when adding new female member with manual payment
    if (!editingMember && paymentMethod !== 'Razorpay' && !paymentScreenshotUrl) {
      setModalError(
        tr(
          'कृपया ₹50 पंजीकरण शुल्क का भुगतान स्क्रीनशॉट / रसीद अपलोड करें (अनिवार्य)',
          'براہ کرم فیس ادائیگی کا اسکرین شاٹ اپ لوڈ کریں (لازمی)',
          'Payment screenshot proof is mandatory. Please upload payment receipt screenshot.'
        )
      );
      return;
    }

    // Require Photo of Female Member
    if (!photoUrl) {
      setModalError(
        tr(
          'कृपया महिला सदस्य की फोटो अपलोड करें (अनिवार्य)',
          'براہ کرم خاتون رکن کی تصویر اپلوڈ کریں (لازمی)',
          'Please upload female member photo (Mandatory)'
        )
      );
      return;
    }

    // Require Aadhaar Front
    if (!aadhaarFrontUrl) {
      setModalError(
        tr(
          'कृपया आधार कार्ड (सामने का भाग) अपलोड करें (अनिवार्य)',
          'براہ کرم آدھار کارڈ (سامنے کا حصہ) اپلوڈ کریں (لازمی)',
          'Please upload Aadhaar card (front side) image (Mandatory)'
        )
      );
      return;
    }

    // Require Aadhaar Back
    if (!aadhaarBackUrl) {
      setModalError(
        tr(
          'कृपया आधार कार्ड (पीछे का भाग) अपलोड करें (अनिवार्य)',
          'براہ کرم آدھار کارڈ (پیچھے کا حصہ) اپلوڈ کریں (لازمی)',
          'Please upload Aadhaar card (back side) image (Mandatory)'
        )
      );
      return;
    }

    setSubmitting(true);
    try {
      if (editingMember) {
        await updateFemaleFamilyMember(editingMember.id, {
          name: name.trim(),
          relation: relation.trim(),
          phone: phone.trim(),
          date_of_birth: dob,
          age: age ? parseInt(age, 10) : undefined,
          aadhaar_number: aadhaarNumber.trim(),
          address: address.trim(),
          photo_url: photoUrl,
          aadhaar_front_url: aadhaarFrontUrl,
          aadhaar_back_url: aadhaarBackUrl,
          monthly_payment: monthlyPayment,
          payment_method: paymentMethod,
          payment_utr: paymentUtr.trim(),
          payment_screenshot_url: paymentScreenshotUrl,
        });
        showToast(
          tr('महिला सदस्य विवरण सफलतापूर्वक अपडेट किया गया', 'خاتون رکن کی تفصیلات کامیابی سے اپ ڈیٹ ہو گئیں', 'Female member updated successfully')
        );
      } else {
        let paymentProof = verifiedRazorpay;
        if (paymentMethod === 'Razorpay' && !paymentProof) {
          paymentProof = await openWebRazorpayCheckout({
            amountINR: feeAmount,
            purpose: 'female_member',
            description: `MFCT Female Member Registration (${name.trim()}) - ₹50`,
            notes: {
              memberName: name.trim(),
              relation: relation.trim(),
              parentUserId: activeUser.id,
            },
            prefill: {
              name: activeUser.name || '',
              contact: phone.trim() || activeUser.phone || '',
              email: activeUser.email || '',
            },
          });
          setVerifiedRazorpay(paymentProof);
        }

        const createdMember = await saveFemaleFamilyMember({
          user_id: activeUser.id,
          name: name.trim(),
          relation: relation.trim(),
          phone: phone.trim(),
          date_of_birth: dob,
          age: age ? parseInt(age, 10) : undefined,
          aadhaar_number: aadhaarNumber.trim(),
          address: address.trim(),
          photo_url: photoUrl,
          aadhaar_front_url: aadhaarFrontUrl,
          aadhaar_back_url: aadhaarBackUrl,
          fee_amount: feeAmount,
          monthly_payment: monthlyPayment,
          payment_method: paymentProof ? paymentProof.paymentMethodLabel : paymentMethod,
          payment_utr: paymentProof ? paymentProof.paymentId : paymentUtr.trim(),
          payment_screenshot_url: paymentProof ? '' : paymentScreenshotUrl,
          status: 'pending',
          ...(paymentProof
            ? {
              razorpayOrderId: paymentProof.orderId,
              razorpayPaymentId: paymentProof.paymentId,
              razorpaySignature: paymentProof.signature,
            }
            : {}),
        });

        let autopaySetUp = false;
        if (monthlyPayment === 'yes' && createdMember?.id) {
          try {
            await enableFemaleMonthlyAutopay({
              user: activeUser,
              member: createdMember,
              deferDays: 30,
            });
            autopaySetUp = true;
          } catch (autoErr: any) {
            await updateFemaleFamilyMember(createdMember.id, { monthly_payment: 'no' }).catch(() => {});
            showToast(
              autoErr instanceof RazorpayCheckoutError && autoErr.code === 'CANCELLED'
                ? tr(
                    'महिला सदस्य पंजीकृत हो गई, परंतु ₹50 ऑटो-पे रद्द किया गया। आप कार्ड से बाद में चालू कर सकते हैं।',
                    'خاتون رکن رجسٹر ہو گئیں، تاہم ₹50 آٹو پے منسوخ کر دیا گیا۔ آپ بعد میں آن کر سکتے ہیں۔',
                    'Female member added, but ₹50 AutoPay setup was cancelled. You can enable it later from the card.'
                  )
                : autoErr?.message || 'Female member added, but AutoPay setup was skipped.',
              'error'
            );
          }
        }

        if (monthlyPayment !== 'yes' || autopaySetUp) {
          showToast(
            autopaySetUp
              ? tr(
                  'महिला सदस्य ₹50 शुल्क और मासिक ऑटो-पे के साथ सफलतापूर्वक पंजीकृत की गई',
                  'خاتون رکن ₹50 فیس اور ماہانہ آٹو پے کے ساتھ کامیابی سے رجسٹر ہو گئیں',
                  'Female member added with ₹50 fee and monthly AutoPay active'
                )
              : tr('महिला सदस्य को ₹50 शुल्क के साथ सफलतापूर्वक पंजीकृत किया गया', 'خاتون رکن کو ₹50 فیس کے ساتھ کامیابی سے رجسٹر کیا گیا', 'Female member added successfully with ₹50 fee receipt')
          );
        }
      }
      setModalOpen(false);
      await loadData();
      window.dispatchEvent(new CustomEvent('mfct:female-members-updated'));
    } catch (err: any) {
      console.error('Save female member error:', err);
      if (err instanceof RazorpayCheckoutError && err.code === 'CANCELLED') {
        setModalError(
          tr('भुगतान रद्द किया गया। आप पुनः प्रयास कर सकते हैं।', 'ادائیگی منسوخ کر دی گئی۔ آپ دوبارہ کوشش کر سکتے ہیں۔', 'Payment cancelled. You can try again.')
        );
      } else {
        setModalError(err.message || 'Failed to save female member');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    try {
      await deleteFemaleFamilyMember(id);
      showToast(tr('महिला सदस्य हटा दिया गया', 'خاتون رکن ہٹا دیا گیا', 'Female member deleted successfully'));
      setDeleteConfirmId(null);
      await loadData();
      window.dispatchEvent(new CustomEvent('mfct:female-members-updated'));
    } catch (err: any) {
      console.error('Delete error:', err);
      showToast(err.message || 'Failed to delete female member', 'error');
    } finally {
      setDeletingId(null);
    }
  };

  const handleToggleFemaleMonthly = async (member: FemaleFamilyMember) => {
    if (updatingMonthlyId) return;
    const isCurrentlyOn = member.monthly_payment === 'yes';
    const nextVal: 'yes' | 'no' = isCurrentlyOn ? 'no' : 'yes';
    const isOwner = member.user_id === activeUser?.id;

    setUpdatingMonthlyId(member.id);
    try {
      if (!isCurrentlyOn && isOwner) {
        const mSt = getFemaleMemberMonthlyStatus(member, donations);
        const verified = await enableFemaleMonthlyAutopay({
          user: activeUser,
          member,
          deferDays: mSt.status === 'paid' ? 30 : 0,
        });
        setMembers((prev) =>
          prev.map((m) =>
            m.id === member.id
              ? {
                  ...m,
                  monthly_payment: 'yes',
                  razorpay_subscription_id: verified.subscriptionId,
                  razorpay_plan_id: verified.planId,
                  autopay_status: verified.subscriptionStatus,
                  autopay_next_charge_at: verified.nextChargeAt || undefined,
                }
              : m
          )
        );
        showToast(
          tr('₹50 मासिक ऑटो-पे सक्रिय हो गया', '₹50 ماہانہ آٹو پے فعال ہو گیا', '₹50/mo AutoPay enabled for female member')
        );
        await loadData();
      } else if (isCurrentlyOn && (isAutopayActiveStatus(member.autopay_status) || member.razorpay_subscription_id)) {
        const confirmed = window.confirm(
          tr(
            `क्या आप ${member.name} का ₹50/माह ऑटो-पे बंद करना चाहते हैं?`,
            `کیا آپ ${member.name} کا ₹50/ماہ آٹو پے بند کرنا چاہتے ہیں؟`,
            `Cancel automatic ₹50/month AutoPay for ${member.name}?`
          )
        );
        if (!confirmed) {
          setUpdatingMonthlyId(null);
          return;
        }
        await disableFemaleMonthlyAutopay({ userId: activeUser.id, member });
        setMembers((prev) =>
          prev.map((m) =>
            m.id === member.id ? { ...m, monthly_payment: 'no', autopay_status: 'cancelled' } : m
          )
        );
        showToast(tr('मासिक ऑटो-पे बंद किया गया', 'ماہانہ آٹو پے بند کر دیا گیا', 'Monthly AutoPay cancelled'));
      } else {
        await updateFemaleFamilyMember(member.id, { monthly_payment: nextVal });
        setMembers((prev) =>
          prev.map((m) => (m.id === member.id ? { ...m, monthly_payment: nextVal } : m))
        );
        showToast(
          nextVal === 'yes'
            ? tr('मासिक शुल्क सक्रिय किया गया', 'ماہانہ فیس فعال ہو گئی', 'Monthly fee enabled for female member')
            : tr('मासिक शुल्क बंद किया गया', 'ماہانہ فیس بند کر دی گئی', 'Monthly fee disabled for female member')
        );
        window.dispatchEvent(new CustomEvent('mfct:female-members-updated'));
      }
    } catch (err: any) {
      if (err instanceof RazorpayCheckoutError && err.code === 'CANCELLED') {
        showToast(
          tr('ऑटो-पे सेटअप रद्द किया गया।', 'آٹو پے سیٹ اپ منسوخ کر دیا گیا۔', 'AutoPay setup cancelled.'),
          'error'
        );
      } else {
        console.error('Toggle female monthly error:', err);
        showToast(err.message || 'Failed to update monthly fee preference', 'error');
      }
    } finally {
      setUpdatingMonthlyId(null);
    }
  };

  const handleEnableFemaleAutopay = async (member: FemaleFamilyMember, isPaidThisMonth: boolean) => {
    if (updatingMonthlyId || member.user_id !== activeUser?.id) return;
    setUpdatingMonthlyId(member.id);
    try {
      await enableFemaleMonthlyAutopay({
        user: activeUser,
        member,
        deferDays: isPaidThisMonth ? 30 : 0,
      });
      showToast(
        tr('₹50 मासिक ऑटो-पे सक्रिय हो गया', '₹50 ماہانہ آٹو پے فعال ہو گیا', '₹50/mo AutoPay enabled')
      );
      await loadData();
    } catch (err: any) {
      if (err instanceof RazorpayCheckoutError && err.code === 'CANCELLED') {
        showToast(
          tr('ऑटो-पे सेटअप रद्द किया गया।', 'آٹو پے سیٹ اپ منسوخ کر دیا گیا۔', 'AutoPay setup cancelled.'),
          'error'
        );
      } else {
        showToast(err?.message || 'Failed to enable AutoPay', 'error');
      }
    } finally {
      setUpdatingMonthlyId(null);
    }
  };

  const handleUpdateStatus = async (id: string, newStatus: 'approved' | 'rejected' | 'pending', reason?: string) => {
    setUpdatingStatusId(id);
    try {
      await updateFemaleFamilyMember(id, {
        status: newStatus,
        rejection_reason: reason !== undefined ? reason : undefined,
      });
      showToast(
        newStatus === 'approved'
          ? tr('महिला सदस्य सफलतापूर्वक सत्यापित हो गई', 'خاتون ممبر کامیابی سے تصدیق ہو گئی', 'Female member verified successfully')
          : newStatus === 'rejected'
            ? tr('महिला सदस्य अस्वीकृत कर दी गई', 'خاتون ممبر مسترد کر دی گئی', 'Female member marked as rejected')
            : tr('स्थिति समीक्षाधीन पर सेट की गई', 'حیثیت زیر جائزہ پر سیٹ کی گئی', 'Status set back to pending review')
      );
      await loadData();
      window.dispatchEvent(new CustomEvent('mfct:female-members-updated'));
    } catch (err: any) {
      console.error('Update female member status error:', err);
      showToast(err.message || 'Failed to update member status', 'error');
    } finally {
      setUpdatingStatusId(null);
    }
  };

  const printPaymentSlip = (member: FemaleFamilyMember) => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      alert('Please allow popups to view the registration slip');
      return;
    }

    const slipNo = `MFCT-FFM-${member.id.replace('ffm_', '').slice(-8).toUpperCase()}`;
    const paymentDate = member.created_at ? new Date(member.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: '2-digit', year: 'numeric' }) : new Date().toLocaleDateString('en-IN');

    printWindow.document.write(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>MFCT Family Female Member Registration Slip - ${slipNo}</title>
  <style>
    @page { size: A4 portrait; margin: 15mm; }
    * { box-sizing: border-box; }
    body { font-family: Arial, sans-serif; background: #fff; color: #17211c; padding: 20px; font-size: 13px; line-height: 1.5; }
    .slip {
      max-width: 650px;
      margin: 0 auto;
      border: 2px dashed #0c4a2b;
      padding: 30px;
      position: relative;
      background: #fafaf8;
      border-radius: 12px;
    }
    .header { text-align: center; border-bottom: 2px solid #c8a84b; padding-bottom: 14px; margin-bottom: 18px; }
    .logo { width: 75px; height: 75px; object-fit: contain; margin-bottom: 8px; }
    .trust-name { font-size: 20px; font-weight: 800; color: #0c4a2b; margin: 0; }
    .trust-sub { font-size: 11px; color: #666; margin-top: 2px; }
    .badge { display: inline-block; background: #c8a84b; color: #0c2016; font-size: 11px; font-weight: 800; padding: 4px 14px; border-radius: 20px; margin-top: 8px; }
    .details-table { width: 100%; border-collapse: collapse; margin-top: 15px; }
    .details-table th, .details-table td { padding: 10px 12px; text-align: left; border-bottom: 1px solid #e0dfd5; font-size: 12px; }
    .details-table th { width: 45%; color: #444; font-weight: 600; background: rgba(200,168,75,0.08); }
    .details-table td { font-weight: 700; color: #111; }
    .amount { font-size: 16px; color: #0c4a2b; font-weight: 900; }
    .footer { margin-top: 25px; text-align: center; font-size: 11px; color: #777; border-top: 1px solid #e0dfd5; padding-top: 12px; }
    .stamp { margin-top: 15px; display: flex; justify-content: space-between; align-items: flex-end; padding: 0 10px; }
    .seal-box { border: 1.5px solid #0c4a2b; padding: 6px 12px; border-radius: 8px; font-weight: 800; font-size: 11px; color: #0c4a2b; text-align: center; }
  </style>
</head>
<body>
  <div class="slip">
    <div class="header">
      <img src="${MFCT_LOGO_BASE64}" class="logo" alt="MFCT Logo" />
      <h1 class="trust-name">Mohammad Faeem Charitable Trust (MFCT)</h1>
      <p class="trust-sub">Regd. Public Charitable Trust • Supporting Community & Empowering Families</p>
      <div class="badge">महिला पारिवारिक सदस्य पंजीकरण रसीद • FEMALE FAMILY MEMBER SLIP</div>
    </div>
    
    <table class="details-table">
      <tr><th>रसीद संख्या (Receipt / Slip No.)</th><td>${slipNo}</td></tr>
      <tr><th>मुख्य सदस्य का नाम (Primary Member)</th><td>${activeUser.name} (${activeUser.membershipId || activeUser.id})</td></tr>
      <tr><th>महिला सदस्य का नाम (Female Member Name)</th><td>${member.name}</td></tr>
      <tr><th>सदस्य से संबंध (Relationship)</th><td>${member.relation}</td></tr>
      <tr><th>आयु / जन्म तिथि (Age / DOB)</th><td>${member.age ? `${member.age} वर्ष (Years)` : member.date_of_birth || 'N/A'}</td></tr>
      <tr><th>मोबाइल नंबर (Phone)</th><td>${member.phone || 'N/A'}</td></tr>
      <tr><th>आधार संख्या (Aadhaar No.)</th><td>${member.aadhaar_number || 'N/A'}</td></tr>
      <tr><th>पंजीकरण शुल्क (Registration Fee)</th><td class="amount">₹50.00 (Fifty Rupees Only)</td></tr>
      <tr><th>भुगतान माध्यम (Payment Mode)</th><td>${member.payment_method || 'UPI'}</td></tr>
      <tr><th>बैंक लेनदेन संख्या (UTR / Ref No.)</th><td style="font-family: monospace;">${member.payment_utr || 'Pending'}</td></tr>
      <tr><th>पंजीकरण तिथि (Registration Date)</th><td>${paymentDate}</td></tr>
      <tr><th>सत्यापन स्थिति (Verification Status)</th><td>${member.status === 'approved' ? '✓ VERIFIED & ACTIVE' : '⏳ PENDING EXECUTIVE AUDIT'}</td></tr>
    </table>

    <div class="stamp">
      <div class="seal-box">
        MOHAMMAD FAEEM CHARITABLE TRUST<br/>
        <span style="font-size: 9px; font-weight: 500;">OFFICIAL WELFARE ENROLLMENT</span>
      </div>
      <div style="text-align: right;">
        <p style="font-size: 11px; font-weight: 700; margin: 0; color: #0c4a2b;">Authorized Signatory</p>
        <p style="font-size: 10px; color: #666; margin: 2px 0 0 0;">MFCT Welfare Desk</p>
      </div>
    </div>

    <div class="footer">
      This is an official computer-generated fee receipt of Mohammad Faeem Charitable Trust for family female member welfare enrollment.
    </div>
  </div>
  <script>window.onload = function() { window.print(); };</script>
</body>
</html>`);
    printWindow.document.close();
  };

  const totalMembersCount = members.length;
  const verifiedCount = members.filter((m) => m.status === 'approved').length;
  const pendingCount = members.filter((m) => m.status !== 'approved').length;
  const totalFeesCollected = totalMembersCount * 50;

  return (
    <div className="space-y-6 animate-fade-in font-sans">
      {/* Toast Alert */}
      {toastMsg && (
        <div
          className={`fixed bottom-6 right-6 z-50 px-5 py-3 rounded-2xl shadow-2xl flex items-center gap-3 text-sm font-bold text-white transition-all transform animate-bounce ${toastMsg.type === 'success' ? 'bg-emerald-600' : 'bg-rose-600'
            }`}
        >
          {toastMsg.type === 'success' ? <CheckCircle2 className="w-5 h-5" /> : <AlertCircle className="w-5 h-5" />}
          <span>{toastMsg.text}</span>
        </div>
      )}

      {/* Hero Welcome Banner */}
      <div
        className="rounded-3xl p-6 sm:p-8 text-white relative overflow-hidden shadow-2xl"
        style={{
          background: 'linear-gradient(135deg, #0c2b1d 0%, #081a12 100%)',
          border: '1px solid rgba(200,168,75,0.3)',
        }}
      >
        <div
          className="absolute -right-16 -top-16 w-56 h-56 rounded-full blur-3xl pointer-events-none"
          style={{ background: 'rgba(200,168,75,0.18)' }}
        />

        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div
              className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-xs font-bold"
              style={{
                background: 'rgba(200,168,75,0.15)',
                color: 'var(--mfct-gold)',
                border: '1px solid rgba(200,168,75,0.35)',
              }}
            >
              <Heart className="w-3.5 h-3.5 fill-current" />
              <span>{tr('महिला सशक्तिकरण एवं परिवार सुरक्षा', 'خواتین کو بااختیار بنانا اور خاندانی تحفظ', 'Women Empowerment & Family Welfare')}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              {tr('महिला पारिवारिक सदस्य', 'خواتین خاندانی ارکان', 'Female Family Members')}
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              {tr(
                'अपने परिवार की केवल महिला सदस्यों को जोड़ें। अनुमत संयोजन: 2 बेटी, 2 बहन, या 1 बहन 1 बेटी (अधिकतम 2 सदस्य, ₹50 प्रति सदस्य पंजीकरण शुल्क)।',
                'اپنے خاندان کی صرف خواتین اراکین کو شامل کریں۔ جائز مجموعہ: 2 بیٹیاں، 2 بہنیں، یا 1 بہن 1 بیٹی (زیادہ سے زیادہ 2 اراکین، فیس ₹50 فی ممبر)۔',
                'Only female family members can be enrolled. Allowed combinations: 2 Daughters, 2 Sisters, or 1 Sister + 1 Daughter (Max 2 members, ₹50 registration fee per member).'
              )}
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {isLimitReached ? (
              <div className="px-5 py-3 rounded-2xl text-xs font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-amber-400" />
                <span>{tr('अधिकतम 2 सदस्य पूर्ण (2/2)', 'زیادہ سے زیادہ 2 ارکان مکمل (2/2)', 'Limit Reached (2/2 Members)')}</span>
              </div>
            ) : (
              <button
                onClick={openAddModal}
                className="mfct-btn-gold py-3 px-5 rounded-2xl text-xs font-bold flex items-center gap-2 cursor-pointer shadow-lg hover:scale-102 transition-all"
              >
                <Plus className="w-4 h-4 stroke-[3]" />
                <span>{tr('नई महिला सदस्य जोड़ें', 'نئی خاتون رکن شامل کریں', 'Add Female Member')}</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Allowed Combination Guide Card */}
      <div className="p-4 rounded-2xl bg-gradient-to-r from-pink-50 to-rose-50 dark:from-pink-950/40 dark:to-rose-950/30 border border-pink-200 dark:border-pink-800/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-pink-100 dark:bg-pink-900/60 text-pink-600 dark:text-pink-300 flex items-center justify-center shrink-0">
            <Heart className="w-5 h-5 fill-current" />
          </div>
          <div>
            <h4 className="font-extrabold text-pink-950 dark:text-pink-200 text-xs sm:text-sm">
              {tr(
                'मान्य पारिवारिक संयोजन (अधिकतम 2 सदस्य)',
                'جائز خاندانی مجموعہ (زیادہ سے زیادہ 2 اراکین)',
                'Allowed Family Combinations (Max 2 Members)'
              )}
            </h4>
            <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px] font-bold">
              <span className="px-2.5 py-0.5 rounded-full bg-pink-200/70 dark:bg-pink-900/60 text-pink-900 dark:text-pink-200">
                1) 2 {tr('बेटी', 'بیٹیاں', 'Daughters')}
              </span>
              <span className="text-pink-400">•</span>
              <span className="px-2.5 py-0.5 rounded-full bg-pink-200/70 dark:bg-pink-900/60 text-pink-900 dark:text-pink-200">
                2) 2 {tr('बहन', 'بہنیں', 'Sisters')}
              </span>
              <span className="text-pink-400">•</span>
              <span className="px-2.5 py-0.5 rounded-full bg-pink-200/70 dark:bg-pink-900/60 text-pink-900 dark:text-pink-200">
                3) 1 {tr('बहन', 'بہن', 'Sister')} + 1 {tr('बेटी', 'بیٹی', 'Daughter')}
              </span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
          <span
            className={`px-3 py-1 rounded-full font-black text-[11px] border ${isLimitReached
              ? 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-700'
              : 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-700'
              }`}
          >
            {userOwnMembers.length} / 2 {tr('स्थान उपयोग', 'سیٹیں استعمال', 'Slots Used')}
          </span>
        </div>
      </div>

      {/* Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {tr('कुल महिला सदस्य', 'کل خواتین ارکان', 'Total Female Members')}
          </span>
          <p className="text-2xl font-black mt-1 text-slate-900 dark:text-white">
            {loading ? (
              <span className="inline-block w-12 h-7 bg-slate-200 dark:bg-slate-800 rounded-md animate-pulse align-middle" />
            ) : (
              totalMembersCount
            )}
          </p>
          <span className="text-[11px] text-slate-500 mt-1 block">
            {tr('परिवार में नामांकित', 'خاندان میں شامل', 'Enrolled in family registry')}
          </span>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {tr('सत्यापित सदस्य', 'تصدیق شدہ ارکان', 'Verified Members')}
          </span>
          <p className="text-2xl font-black mt-1 text-emerald-600 dark:text-emerald-400">
            {loading ? (
              <span className="inline-block w-12 h-7 bg-emerald-100 dark:bg-emerald-950/60 rounded-md animate-pulse align-middle" />
            ) : (
              verifiedCount
            )}
          </p>
          <span className="text-[11px] text-emerald-600 dark:text-emerald-400 mt-1 block">
            {tr('सक्रिय व सत्यापित', 'فعال اور تصدیق شدہ', 'Active and verified')}
          </span>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {tr('सत्यापन प्रक्रियाधीन', 'زیر التوا تصدیق', 'Pending Verification')}
          </span>
          <p className="text-2xl font-black mt-1 text-amber-500 dark:text-amber-400">
            {loading ? (
              <span className="inline-block w-12 h-7 bg-amber-100 dark:bg-amber-950/60 rounded-md animate-pulse align-middle" />
            ) : (
              pendingCount
            )}
          </p>
          <span className="text-[11px] text-amber-600 dark:text-amber-400 mt-1 block">
            {tr('यूटीआर ऑडिट के अधीन', 'یو ٹی آر آڈٹ کے تحت', 'Under UTR audit review')}
          </span>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {tr('कुल शुल्क भुगतान', 'کل فیس کی ادائیگی', 'Total Fee Paid (₹50/member)')}
          </span>
          <p className="text-2xl font-black mt-1 text-[#0c4a2b] dark:text-emerald-400">
            {loading ? (
              <span className="inline-block w-16 h-7 bg-slate-200 dark:bg-slate-800 rounded-md animate-pulse align-middle" />
            ) : (
              `₹${totalFeesCollected}`
            )}
          </p>
          <span className="text-[11px] text-slate-500 mt-1 block">
            {tr('₹50 प्रति महिला सदस्य', '₹50 فی خاتون رکن', '₹50 per female member')}
          </span>
        </div>
      </div>

      {/* Members List Container */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-5 sm:p-7 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h2 className="text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <Users className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
              <span>{tr('पंजीकृत पारिवारिक महिला सदस्य', 'رجسٹرڈ خواتین خاندانی ارکان', 'Registered Family Female Members')}</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {tr(
                'आपके द्वारा ट्रस्ट में नामांकित परिवार की महिला सदस्यों का पूर्ण विवरण एवं भुगतान स्थिति',
                'خاندان کی خواتین اراکین کی مکمل تفصیلات اور ادائیگی کی حیثیت',
                'Complete listing of female family members and verification status'
              )}
            </p>
          </div>

          <button
            onClick={openAddModal}
            className="self-start sm:self-auto px-4 py-2 rounded-xl text-xs font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 flex items-center gap-2 transition-all cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{tr('+ महिला सदस्य जोड़ें (शुल्क ₹50)', '+ خاتون رکن شامل کریں (فیس ₹50)', '+ Add Member (Fee ₹50)')}</span>
          </button>
        </div>

        {/* Content Body */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 mt-6">
            <FemaleMemberCardSkeleton />
            <FemaleMemberCardSkeleton />
            <FemaleMemberCardSkeleton />
          </div>
        ) : members.length === 0 ? (
          <div className="py-16 text-center space-y-4 max-w-md mx-auto">
            <div className="w-16 h-16 rounded-3xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center mx-auto text-emerald-600">
              <Heart className="w-8 h-8 fill-emerald-100 dark:fill-emerald-900/50" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {tr('कोई महिला सदस्य नहीं जोड़ी गई है', 'کوئی خاتون رکن شامل نہیں کی گئی', 'No Female Family Members Added Yet')}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {tr(
                  'परिवार की महिला सदस्यों (जैसे पत्नी, माँ, बेटी, बहन) को केवल ₹50 शुल्क के साथ जोड़ें ताकि उन्हें ट्रस्ट कल्याण योजनाओं में मान्यता मिल सके।',
                  'خاندان کی خواتین اراکین کو صرف ₹50 فیس کے ساتھ رجسٹر کریں تاکہ وہ ٹرسٹ کی فلاحی اسکیموں میں شامل ہو سکیں۔',
                  'Add female members of your family for just ₹50 fee each to ensure their official recognition and mutual solace assistance.'
                )}
              </p>
            </div>
            <button
              onClick={openAddModal}
              className="mfct-btn-gold py-2.5 px-5 rounded-xl text-xs font-bold inline-flex items-center gap-2 cursor-pointer shadow-md"
            >
              <Plus className="w-4 h-4 stroke-[3]" />
              <span>{tr('पहली महिला सदस्य जोड़ें (₹50)', 'پہلی خاتون رکن شامل کریں (₹50)', 'Add First Female Member (₹50)')}</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 mt-6">
            {members.map((member) => {
              const relObj = FEMALE_RELATION_OPTIONS.find((r) => r.value === member.relation);
              const relLabel = relObj ? (language === 'hi' ? relObj.labelHi : language === 'ur' ? relObj.labelUr : relObj.labelEn) : member.relation;
              const isApproved = member.status === 'approved';
              const isRejected = member.status === 'rejected';

              return (
                <div
                  key={member.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-5 space-y-4 hover:shadow-md transition-all flex flex-col justify-between"
                >
                  <div className="space-y-3.5">
                    {/* Header Row */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        {member.photo_url ? (
                          <img
                            src={member.photo_url}
                            alt={member.name}
                            onClick={() => setPreviewImage({ url: member.photo_url!, title: `${member.name} (Photo)` })}
                            className="w-12 h-12 rounded-2xl object-cover ring-2 ring-emerald-500/20 cursor-pointer hover:scale-105 transition-transform"
                            title={tr('फोटो बड़ी देखें', 'تصویر بڑی دیکھیں', 'Click to view photo')}
                          />
                        ) : (
                          <div className="w-12 h-12 rounded-2xl bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 flex items-center justify-center font-black text-lg">
                            {member.name.charAt(0).toUpperCase()}
                          </div>
                        )}
                        <div>
                          <h4 className="font-extrabold text-sm text-slate-900 dark:text-white">{member.name}</h4>
                          <span className="inline-block mt-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                            {relLabel}
                          </span>
                        </div>
                      </div>

                      {/* Status Badge */}
                      <span
                        className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider flex items-center gap-1 ${isApproved
                          ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700'
                          : isRejected
                            ? 'bg-rose-100 dark:bg-rose-950 text-rose-800 dark:text-rose-300 border border-rose-300 dark:border-rose-700'
                            : 'bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700'
                          }`}
                      >
                        {isApproved ? (
                          <>
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                            <span>{tr('सत्यापित', 'تصدیق شدہ', 'Verified')}</span>
                          </>
                        ) : isRejected ? (
                          <>
                            <XCircle className="w-3 h-3 text-rose-600" />
                            <span>{tr('अस्वीकृत', 'مسترد', 'Rejected')}</span>
                          </>
                        ) : (
                          <>
                            <Loader2 className="w-3 h-3 text-amber-600 animate-spin" />
                            <span>{tr('प्रक्रियाधीन', 'زیر جائزہ', 'Pending')}</span>
                          </>
                        )}
                      </span>
                    </div>

                    {/* Member Details */}
                    <div className="space-y-1.5 text-xs text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-900/60 p-3 rounded-xl border border-slate-100 dark:border-slate-800/80">
                      {member.age ? (
                        <div className="flex justify-between items-center">
                          <span className="text-slate-400">{tr('आयु (Age):', 'عمر:', 'Age:')}</span>
                          <span className="font-bold text-slate-800 dark:text-slate-200">{member.age} {tr('वर्ष', 'سال', 'Years')}</span>
                        </div>
                      ) : member.date_of_birth ? (
                        <div className="flex justify-between items-center">
                          <span className="text-slate-400">{tr('जन्म तिथि:', 'تاریخ پیدائش:', 'DOB:')}</span>
                          <span className="font-bold text-slate-800 dark:text-slate-200">{member.date_of_birth}</span>
                        </div>
                      ) : null}

                      {member.phone && (
                        <div className="flex justify-between items-center">
                          <span className="text-slate-400">{tr('संपर्क:', 'فون:', 'Phone:')}</span>
                          <span className="font-bold text-slate-800 dark:text-slate-200">{member.phone}</span>
                        </div>
                      )}

                      {member.aadhaar_number && (
                        <div className="flex justify-between items-center">
                          <span className="text-slate-400">{tr('आधार संख्या:', 'آدھار:', 'Aadhaar:')}</span>
                          <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                            •••• •••• {member.aadhaar_number.slice(-4)}
                          </span>
                        </div>
                      )}

                      <div className="flex justify-between items-center pt-1 border-t border-slate-200/60 dark:border-slate-800">
                        <span className="text-slate-400">{tr('पंजीकरण शुल्क:', 'فیس:', 'Fee Paid:')}</span>
                        <span className="font-black text-emerald-600 dark:text-emerald-400">
                          ₹{member.fee_amount || 50} ({member.payment_method || 'UPI'})
                        </span>
                      </div>

                      {member.payment_utr && (
                        <div className="flex justify-between items-center">
                          <span className="text-slate-400">{tr('UTR संख्या:', 'UTR نمبر:', 'UTR No:')}</span>
                          <span className="font-mono font-bold text-[11px] text-slate-700 dark:text-slate-300">
                            {member.payment_utr}
                          </span>
                        </div>
                      )}

                      {/* Monthly Fee Opt-In Toggle & Status Row */}
                      {(() => {
                        const mStatus = monthlyStatusMap.get(member.id);
                        const canToggle = isSuperOrExec || member.user_id === activeUser?.id;
                        const isOptedIn = member.monthly_payment === 'yes';

                        return (
                          <div className="pt-2 border-t border-slate-200/60 dark:border-slate-800 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1">
                                <Calendar className="w-3 h-3 text-emerald-600" />
                                {tr('मासिक शुल्क (₹50/माह)', 'ماہانہ فیس (₹50/ماہ)', 'Monthly Fee (₹50/mo)')}
                              </span>

                              {canToggle ? (
                                <button
                                  type="button"
                                  role="switch"
                                  aria-checked={isOptedIn}
                                  disabled={updatingMonthlyId === member.id}
                                  onClick={() => handleToggleFemaleMonthly(member)}
                                  className={`inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50`}
                                  title={tr('मासिक शुल्क चालू/बंद करें', 'ماہانہ فیس آن/آف کریں', 'Toggle monthly fee')}
                                >
                                  <span className={`text-[10px] font-extrabold ${isOptedIn ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-400'}`}>
                                    {isOptedIn ? tr('हाँ', 'ہاں', 'Yes') : tr('नहीं', 'نہیں', 'No')}
                                  </span>
                                  <span
                                    className={`relative inline-flex h-5 w-9 shrink-0 rounded-full border-2 border-transparent transition-colors ${isOptedIn ? 'bg-emerald-600' : 'bg-slate-300 dark:bg-slate-700'
                                      }`}
                                  >
                                    <span
                                      className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${isOptedIn ? 'translate-x-4' : 'translate-x-0'
                                        }`}
                                    />
                                  </span>
                                </button>
                              ) : (
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${isOptedIn ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'}`}>
                                  {isOptedIn ? tr('हाँ', 'ہاں', 'Yes') : tr('नहीं', 'نہیں', 'No')}
                                </span>
                              )}
                            </div>

                            {isOptedIn && mStatus && mStatus.status !== 'not_opted_in' && (
                              <>
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                                    {currentMonthLabel}
                                  </span>
                                  {mStatus.status === 'paid' ? (
                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                                      {tr('पूर्ण ✓', 'مکمل ✓', 'Paid ✓')}
                                    </span>
                                  ) : mStatus.status === 'pending_verification' ? (
                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300 border border-sky-200 dark:border-sky-800">
                                      {tr('सत्यापन शेष', 'زیر تصدیق', 'Pending Audit')}
                                    </span>
                                  ) : mStatus.status === 'kyc_pending' ? (
                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                                      {tr('KYC लंबित', 'کے وائی سی باقی', 'Awaiting KYC')}
                                    </span>
                                  ) : mStatus.status === 'rejected' ? (
                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
                                      {tr('अस्वीकृत', 'مسترد', 'Rejected')}
                                    </span>
                                  ) : (
                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                                      {tr('बाकी', 'واجب الادا', 'Due')}
                                    </span>
                                  )}
                                </div>

                                {mStatus.latestDate && mStatus.status !== 'kyc_pending' && mStatus.status !== 'rejected' && (
                                  <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-400">
                                    <span>{tr('अंतिम मासिक भुगतान:', 'آخری ماہانہ ادائیگی:', 'Last Monthly Paid:')}</span>
                                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                                      {formatShortDate(mStatus.latestDate, language)}
                                      {mStatus.latestAmount > 0 ? ` • ₹${mStatus.latestAmount}` : ''}
                                    </span>
                                  </div>
                                )}

                                {member.user_id === activeUser?.id && (
                                  isAutopayActiveStatus(member.autopay_status) ? (
                                    <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                                      <Zap className="w-3 h-3" />
                                      <span>{tr('₹50/माह ऑटो-पे सक्रिय है', '₹50/ماہ آٹو پے فعال ہے', '₹50/mo AutoPay Active')}</span>
                                    </div>
                                  ) : member.status === 'approved' ? (
                                    <button
                                      type="button"
                                      disabled={updatingMonthlyId === member.id}
                                      onClick={() => handleEnableFemaleAutopay(member, mStatus.status === 'paid')}
                                      className="w-full mt-1 py-1.5 px-3 rounded-lg text-[11px] font-bold bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50"
                                    >
                                      <Zap className="w-3 h-3" />
                                      <span>{tr('₹50 ऑटो-पे सक्रिय करें', '₹50 آٹو پے فعال کریں', 'Enable ₹50 AutoPay')}</span>
                                    </button>
                                  ) : null
                                )}

                                {mStatus.status === 'due' && member.user_id === activeUser?.id && onOpenMonthlyPay && (
                                  <button
                                    type="button"
                                    onClick={() => onOpenMonthlyPay(member.id)}
                                    className="w-full mt-1 py-1.5 px-3 rounded-lg text-[11px] font-bold bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                                  >
                                    <Heart className="w-3 h-3" />
                                    <span>
                                      {tr(
                                        `मासिक शुल्क जमा करें (₹${FEMALE_MONTHLY_FEE_INR})`,
                                        `ماہانہ فیس ادا کریں (₹${FEMALE_MONTHLY_FEE_INR})`,
                                        `Pay Monthly Fee (₹${FEMALE_MONTHLY_FEE_INR})`
                                      )}
                                    </span>
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        );
                      })()}

                      {(member.aadhaar_front_url || member.aadhaar_back_url) && (
                        <div className="pt-2 border-t border-slate-200/60 dark:border-slate-800 space-y-1.5">
                          <span className="text-[10px] font-extrabold uppercase text-slate-400 flex items-center gap-1">
                            <ShieldCheck className="w-3 h-3 text-emerald-600" />
                            {tr('आधार कार्ड दस्तावेज', 'آدھار دستاویز', 'Aadhaar Documents')}
                          </span>
                          <div className="grid grid-cols-2 gap-2">
                            {member.aadhaar_front_url && (
                              <button
                                type="button"
                                onClick={() => setPreviewImage({ url: member.aadhaar_front_url!, title: `${member.name} - ${tr('आधार कार्ड (सामने)', 'آدھار کارڈ سامنے', 'Aadhaar (Front)')}` })}
                                className="p-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-[10px] font-bold text-emerald-800 dark:text-emerald-300 flex items-center justify-center gap-1 hover:bg-emerald-100 transition-colors cursor-pointer"
                              >
                                <Eye className="w-3 h-3" />
                                <span>{tr('सामने का भाग', 'سامنے', 'Front Side')}</span>
                              </button>
                            )}
                            {member.aadhaar_back_url && (
                              <button
                                type="button"
                                onClick={() => setPreviewImage({ url: member.aadhaar_back_url!, title: `${member.name} - ${tr('आधार कार्ड (पीछे)', 'آدھار کارڈ پیچھے', 'Aadhaar (Back)')}` })}
                                className="p-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-[10px] font-bold text-amber-800 dark:text-amber-300 flex items-center justify-center gap-1 hover:bg-amber-100 transition-colors cursor-pointer"
                              >
                                <Eye className="w-3 h-3" />
                                <span>{tr('पीछे का भाग', 'پیچھے', 'Back Side')}</span>
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Admin Verification Action Bar for Super / Executive Admin */}
                    {isSuperOrExec && (
                      <div className="pt-2.5 border-t border-slate-200/70 dark:border-slate-800 space-y-2 bg-emerald-50/40 dark:bg-emerald-950/20 p-2.5 rounded-xl border border-emerald-200/60 dark:border-emerald-900/40">
                        <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 dark:text-slate-400">
                          <span className="flex items-center gap-1 text-[#0c4a2b] dark:text-emerald-400 font-extrabold">
                            <ShieldCheck className="w-3.5 h-3.5" />
                            {tr('व्यवस्थापक सत्यापन:', 'ایڈمن تصدیقی کارروائی:', 'Admin Verification:')}
                          </span>
                          {member.rejection_reason && (
                            <span className="text-rose-500 text-[10px] truncate max-w-[140px]" title={member.rejection_reason}>
                              {member.rejection_reason}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          {member.status !== 'approved' && (
                            <button
                              type="button"
                              disabled={updatingStatusId === member.id}
                              onClick={() => handleUpdateStatus(member.id, 'approved')}
                              className="flex-1 py-1.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-98 text-white font-black text-xs flex items-center justify-center gap-1.5 shadow-sm transition-all cursor-pointer disabled:opacity-50"
                              title={tr('सत्यापित व स्वीकृत करें', 'تصدیق کریں', 'Approve / Verify Member')}
                            >
                              {updatingStatusId === member.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <CheckCircle2 className="w-3.5 h-3.5" />
                              )}
                              <span>{tr('सत्यापित करें', 'تصدیق کریں', 'Approve / Verify')}</span>
                            </button>
                          )}

                          {member.status !== 'rejected' && (
                            <button
                              type="button"
                              disabled={updatingStatusId === member.id}
                              onClick={() => {
                                setRejectModalMember(member);
                                setRejectionReasonInput('');
                              }}
                              className="py-1.5 px-3 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/60 dark:hover:bg-rose-900 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 font-bold text-xs flex items-center justify-center gap-1 transition-all cursor-pointer disabled:opacity-50"
                              title={tr('अस्वीकार करें', 'مسترد کریں', 'Reject')}
                            >
                              <XCircle className="w-3.5 h-3.5 text-rose-600" />
                              <span>{tr('अस्वीकृत', 'مسترد', 'Reject')}</span>
                            </button>
                          )}

                          {member.status === 'approved' && (
                            <button
                              type="button"
                              disabled={updatingStatusId === member.id}
                              onClick={() => handleUpdateStatus(member.id, 'pending')}
                              className="py-1.5 px-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/60 dark:hover:bg-amber-900 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 font-bold text-[11px] flex items-center justify-center gap-1 transition-all cursor-pointer disabled:opacity-50"
                              title={tr('पुनः समीक्षा में भेजें', 'دوبارہ جائزے میں ڈالیں', 'Set Pending Review')}
                            >
                              <span>{tr('पुनः समीक्षा', 'دوبارہ جائزہ', 'Set Pending')}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Actions Footer */}
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                    <button
                      onClick={() => printPaymentSlip(member)}
                      className="px-3 py-1.5 rounded-xl text-xs font-bold text-[#0c4a2b] dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 flex items-center gap-1.5 cursor-pointer transition-all"
                      title={tr('रसीद प्रिंट / डाउनलोड करें', 'رسید پرنٹ کریں', 'Print Payment Slip')}
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>{tr('रसीद', 'رسید', 'Slip')}</span>
                    </button>

                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => openEditModal(member)}
                        className="p-1.5 rounded-lg text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                        title={tr('संपादित करें', 'ترمیم کریں', 'Edit')}
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>

                      <button
                        onClick={() => setDeleteConfirmId(member.id)}
                        className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors cursor-pointer"
                        title={tr('हटाएं', 'حذف کریں', 'Delete')}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Delete Confirmation Modal */}
      {deleteConfirmId && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 max-w-sm w-full space-y-4 border border-slate-200 dark:border-slate-800 shadow-2xl">
            <div className="w-12 h-12 rounded-2xl bg-rose-100 dark:bg-rose-950/60 text-rose-600 flex items-center justify-center mx-auto">
              <Trash2 className="w-6 h-6" />
            </div>
            <div className="text-center space-y-1">
              <h3 className="font-extrabold text-base text-slate-900 dark:text-white">
                {tr('महिला सदस्य को हटाएं?', 'خاتون رکن کو ہٹائیں؟', 'Delete Female Member?')}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {tr(
                  'क्या आप वाकई इस महिला सदस्य को हटाना चाहते हैं? यह क्रिया पूर्ववत नहीं की जा सकती।',
                  'کیا آپ واقعی اس خاتون رکن کو ہٹانا چاہتے ہیں؟',
                  'Are you sure you want to remove this female member from your family registry?'
                )}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDeleteConfirmId(null)}
                className="py-2.5 px-4 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 transition-colors cursor-pointer"
              >
                {tr('रद्द करें', 'منسوخ کریں', 'Cancel')}
              </button>
              <button
                type="button"
                disabled={Boolean(deletingId)}
                onClick={() => handleDelete(deleteConfirmId)}
                className="py-2.5 px-4 rounded-xl text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-md"
              >
                {deletingId ? <Loader2 className="w-4 h-4 animate-spin" /> : tr('हटाएं', 'حذف کریں', 'Delete')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Admin Rejection Modal with Reason */}
      {rejectModalMember && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 max-w-sm w-full space-y-4 border border-slate-200 dark:border-slate-800 shadow-2xl">
            <div className="w-12 h-12 rounded-2xl bg-rose-100 dark:bg-rose-950/60 text-rose-600 flex items-center justify-center mx-auto">
              <XCircle className="w-6 h-6" />
            </div>
            <div className="text-center space-y-1">
              <h3 className="font-extrabold text-base text-slate-900 dark:text-white">
                {tr('महिला सदस्य अस्वीकृत करें?', 'خاتون ممبر مسترد کریں؟', 'Reject Female Member?')}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {rejectModalMember.name} ({rejectModalMember.relation})
              </p>
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                {tr('अस्वीकृति का कारण (वैकल्पिक)', 'وجہ مسترد (اختیاری)', 'Rejection Reason (Optional)')}
              </label>
              <input
                type="text"
                value={rejectionReasonInput}
                onChange={(e) => setRejectionReasonInput(e.target.value)}
                placeholder={tr('उदा. अवैध UTR या अस्पष्ट आधार कार्ड', 'مثال: غلط یو ٹی آر', 'e.g. Invalid UTR or blurry document')}
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white outline-none focus:border-rose-500"
              />
            </div>
            <div className="grid grid-cols-2 gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  setRejectModalMember(null);
                  setRejectionReasonInput('');
                }}
                className="py-2.5 px-4 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 transition-colors cursor-pointer"
              >
                {tr('रद्द करें', 'منسوخ کریں', 'Cancel')}
              </button>
              <button
                type="button"
                disabled={updatingStatusId === rejectModalMember.id}
                onClick={async () => {
                  const mId = rejectModalMember.id;
                  const reason = rejectionReasonInput.trim();
                  setRejectModalMember(null);
                  setRejectionReasonInput('');
                  await handleUpdateStatus(mId, 'rejected', reason);
                }}
                className="py-2.5 px-4 rounded-xl text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-md"
              >
                {updatingStatusId === rejectModalMember.id ? <Loader2 className="w-4 h-4 animate-spin" /> : tr('अस्वीकृत करें', 'مسترد کریں', 'Confirm Reject')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ADD / EDIT MODAL */}
      {modalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-3 sm:p-5 overflow-y-auto animate-fade-in">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-2xl w-full border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
            {/* Modal Header */}
            <div
              className="p-5 text-white flex items-center justify-between shrink-0"
              style={{ background: 'linear-gradient(135deg, #0c2b1d 0%, #081a12 100%)', borderBottom: '1px solid rgba(200,168,75,0.3)' }}
            >
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-white/10 flex items-center justify-center" style={{ color: 'var(--mfct-gold)' }}>
                  <Heart className="w-4 h-4 fill-current" />
                </div>
                <div>
                  <h3 className="font-extrabold text-sm sm:text-base text-white">
                    {editingMember
                      ? tr('महिला सदस्य विवरण संपादित करें', 'خاتون رکن میں ترمیم کریں', 'Edit Female Family Member')
                      : tr('नई महिला पारिवारिक सदस्य जोड़ें', 'نئی خاتون خاندانی رکن شامل کریں', 'Add Female Family Member')}
                  </h3>
                  <p className="text-[11px] text-amber-300 font-semibold">
                    {tr('पंजीकरण शुल्क: ₹50 मात्र', 'رجسٹریشن فیس: صرف ₹50', 'Registration Fee: ₹50 Only')}
                  </p>
                </div>
              </div>

              <button
                onClick={() => setModalOpen(false)}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleSubmit} className="p-5 sm:p-6 overflow-y-auto space-y-6 flex-1 text-slate-800 dark:text-slate-200 text-xs">
              {modalError && (
                <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span className="font-bold">{modalError}</span>
                </div>
              )}

              {/* STEP 1: PERSONAL DETAILS */}
              <div className="space-y-4">
                <h4 className="font-extrabold text-xs uppercase tracking-wider text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5 pb-2 border-b border-slate-100 dark:border-slate-800">
                  <UserIcon className="w-4 h-4" />
                  <span>{tr('1. महिला सदस्य की व्यक्तिगत जानकारी', '1. خاتون کی ذاتی تفصیلات', '1. Personal Details of Female Member')}</span>
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Full Name */}
                  <div className="space-y-1.5">
                    <label className="font-bold text-slate-700 dark:text-slate-300">
                      {tr('महिला सदस्य का पूरा नाम *', 'خاتون رکن کا پورا نام *', 'Female Member Full Name *')}
                    </label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder={tr('उदा. फातिमा खातून', 'مثال: فاطمہ خاتون', 'e.g. Fatima Khatoon')}
                      className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold text-slate-900 dark:text-white outline-none focus:border-emerald-600 transition-all"
                    />
                  </div>

                  {/* Relationship */}
                  <div className="space-y-1.5">
                    <label className="font-bold text-slate-700 dark:text-slate-300">
                      {tr('मुख्य सदस्य से संबंध *', 'رشتہ *', 'Relation to Member *')}
                    </label>
                    <select
                      value={relation}
                      onChange={(e) => setRelation(e.target.value)}
                      className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold text-slate-900 dark:text-white outline-none focus:border-emerald-600 transition-all cursor-pointer"
                    >
                      {FEMALE_RELATION_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {language === 'hi' ? opt.labelHi : language === 'ur' ? opt.labelUr : opt.labelEn}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Age */}
                  <div className="space-y-1.5">
                    <label className="font-bold text-slate-700 dark:text-slate-300">
                      {tr('आयु (वर्ष)', 'عمر (سال)', 'Age (Years)')}
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="120"
                      value={age}
                      onChange={(e) => setAge(e.target.value)}
                      placeholder="e.g. 28"
                      className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold text-slate-900 dark:text-white outline-none focus:border-emerald-600 transition-all"
                    />
                  </div>

                  {/* Date of Birth */}
                  <div className="space-y-1.5">
                    <label className="font-bold text-slate-700 dark:text-slate-300">
                      {tr('जन्म तिथि', 'تاریخ پیدائش', 'Date of Birth')}
                    </label>
                    <input
                      type="date"
                      value={dob}
                      onChange={(e) => setDob(e.target.value)}
                      className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold text-slate-900 dark:text-white outline-none focus:border-emerald-600 transition-all cursor-pointer"
                    />
                  </div>

                  {/* Phone */}
                  <div className="space-y-1.5">
                    <label className="font-bold text-slate-700 dark:text-slate-300">
                      {tr('मोबाइल नंबर (वैकल्पिक)', 'موبائل نمبر (اختیاری)', 'Mobile Number (Optional)')}
                    </label>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="e.g. 9876543210"
                      className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold text-slate-900 dark:text-white outline-none focus:border-emerald-600 transition-all"
                    />
                  </div>

                  {/* Aadhaar Number */}
                  <div className="space-y-1.5">
                    <label className="font-bold text-slate-700 dark:text-slate-300">
                      {tr('आधार संख्या / पहचान पत्र', 'آدھار نمبر', 'Aadhaar / ID Card Number')}
                    </label>
                    <input
                      type="text"
                      maxLength={14}
                      value={aadhaarNumber}
                      onChange={(e) => setAadhaarNumber(e.target.value)}
                      placeholder="e.g. 1234 5678 9012"
                      className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono font-semibold text-slate-900 dark:text-white outline-none focus:border-emerald-600 transition-all"
                    />
                  </div>
                </div>

                {/* Photo Upload */}
                <div className="space-y-1.5">
                  <label className="font-bold text-slate-700 dark:text-slate-300">
                    {tr('महिला सदस्य की पासपोर्ट साइज फोटो * (अनिवार्य)', 'خاتون کی تصویر * (لازمی)', 'Photo of Female Member * (Mandatory)')}
                  </label>
                  <div className="flex items-center gap-4">
                    {photoUrl ? (
                      <div className="relative w-16 h-16 rounded-2xl overflow-hidden border border-emerald-500 shrink-0 shadow-sm">
                        <img src={photoUrl} alt="Preview" className="w-full h-full object-cover" />
                        <button
                          type="button"
                          onClick={() => setPhotoUrl('')}
                          className="absolute top-0.5 right-0.5 bg-rose-600 text-white p-0.5 rounded-full cursor-pointer hover:bg-rose-700 transition-colors"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ) : null}

                    <label className="flex-1 border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-emerald-500 rounded-2xl p-3 text-center cursor-pointer transition-colors bg-slate-50 dark:bg-slate-800/50">
                      <input
                        type="file"
                        accept="image/*"
                        className="sr-only"
                        onChange={handlePhotoUpload}
                        disabled={uploadingPhoto}
                      />
                      {uploadingPhoto ? (
                        <div className="flex items-center justify-center gap-2 text-emerald-600 font-bold">
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>{tr('फोटो अपलोड हो रही है...', 'تصویر اپلوڈ ہو رہی ہے...', 'Uploading photo...')}</span>
                        </div>
                      ) : (
                        <div className="flex items-center justify-center gap-2 text-slate-600 dark:text-slate-400 font-semibold">
                          <UploadCloud className="w-4 h-4 text-emerald-600" />
                          <span>{photoUrl ? tr('फोटो बदलें', 'تصویر تبدیل کریں', 'Change Photo') : tr('फोटो अपलोड करें (JPG / PNG, अधिकतम 5MB)', 'تصویر اپلوڈ کریں', 'Upload Member Photo (JPG/PNG, Max 5MB)')}</span>
                        </div>
                      )}
                    </label>
                  </div>
                </div>

                {/* Aadhaar Card Front & Back Uploads */}
                <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <h5 className="font-extrabold text-xs uppercase tracking-wider text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4" />
                    <span>{tr('आधार कार्ड दस्तावेज (सामने और पीछे का भाग) * (अनिवार्य)', 'آدھار کارڈ دستاویزات (سامنے اور پیچھے) * (لازمی)', 'Aadhaar Card Images (Front & Back - Mandatory) *')}</span>
                  </h5>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {/* Front Side */}
                    <div className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-800 dark:text-slate-200 text-xs">
                          {tr('आधार कार्ड (सामने का भाग) *', 'آدھار کارڈ (سامنے کا حصہ) *', 'Aadhaar Card (Front Side) *')}
                        </span>
                        {aadhaarFrontUrl && (
                          <button
                            type="button"
                            onClick={() => setAadhaarFrontUrl('')}
                            className="text-rose-500 hover:text-rose-700 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <X className="w-3 h-3" /> {tr('हटाएं', 'ہٹائیں', 'Remove')}
                          </button>
                        )}
                      </div>

                      {aadhaarFrontUrl ? (
                        <div
                          className="relative rounded-xl overflow-hidden border border-emerald-400/60 h-24 bg-slate-900 flex items-center justify-center cursor-pointer group/prev"
                          onClick={() => setPreviewImage({ url: aadhaarFrontUrl, title: `${name || 'Member'} - ${tr('आधार कार्ड (सामने)', 'آدھار کارڈ سامنے', 'Aadhaar Front')}` })}
                        >
                          <img src={aadhaarFrontUrl} alt="Aadhaar Front Preview" className="w-full h-full object-contain" />
                          <div className="absolute inset-0 bg-black/40 opacity-0 group-hover/prev:opacity-100 flex items-center justify-center text-white text-xs font-bold gap-1.5 transition-opacity">
                            <Eye className="w-4 h-4" />
                            <span>{tr('बड़ा देखें', 'دیکھیں', 'View Full')}</span>
                          </div>
                        </div>
                      ) : (
                        <div className="h-20 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 flex flex-col items-center justify-center text-slate-400 text-xs bg-white dark:bg-slate-900">
                          <FileText className="w-5 h-5 mb-0.5 text-slate-400" />
                          <span className="text-[11px]">{tr('सामने का भाग संलग्न नहीं है', 'سامنے کا حصہ منسلک نہیں', 'No Front Document')}</span>
                        </div>
                      )}

                      <label className="block w-full py-2 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:border-emerald-600 text-slate-700 dark:text-slate-200 text-xs font-semibold text-center cursor-pointer transition-colors">
                        <input
                          type="file"
                          accept="image/*"
                          className="sr-only"
                          onChange={handleAadhaarFrontUpload}
                          disabled={uploadingAadhaarFront}
                        />
                        {uploadingAadhaarFront ? (
                          <span className="flex items-center justify-center gap-1.5 text-emerald-600 font-bold">
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            {tr('अपलोड हो रहा है...', 'اپلوڈ ہو رہا ہے...', 'Uploading...')}
                          </span>
                        ) : (
                          <span className="flex items-center justify-center gap-1.5">
                            <UploadCloud className="w-3.5 h-3.5 text-emerald-600" />
                            {aadhaarFrontUrl
                              ? tr('सामने का भाग बदलें', 'تبدیل کریں', 'Replace Front')
                              : tr('सामने का भाग अपलोड करें', 'اپلوڈ کریں', 'Upload Front')}
                          </span>
                        )}
                      </label>
                    </div>

                    {/* Back Side */}
                    <div className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-800 dark:text-slate-200 text-xs">
                          {tr('आधार कार्ड (पीछे का भाग) *', 'آدھار کارڈ (پیچھے کا حصہ) *', 'Aadhaar Card (Back Side) *')}
                        </span>
                        {aadhaarBackUrl && (
                          <button
                            type="button"
                            onClick={() => setAadhaarBackUrl('')}
                            className="text-rose-500 hover:text-rose-700 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <X className="w-3 h-3" /> {tr('हटाएं', 'ہٹائیں', 'Remove')}
                          </button>
                        )}
                      </div>

                      {aadhaarBackUrl ? (
                        <div
                          className="relative rounded-xl overflow-hidden border border-amber-400/60 h-24 bg-slate-900 flex items-center justify-center cursor-pointer group/prev"
                          onClick={() => setPreviewImage({ url: aadhaarBackUrl, title: `${name || 'Member'} - ${tr('आधार कार्ड (पीछे)', 'آدھار کارڈ پیچھے', 'Aadhaar Back')}` })}
                        >
                          <img src={aadhaarBackUrl} alt="Aadhaar Back Preview" className="w-full h-full object-contain" />
                          <div className="absolute inset-0 bg-black/40 opacity-0 group-hover/prev:opacity-100 flex items-center justify-center text-white text-xs font-bold gap-1.5 transition-opacity">
                            <Eye className="w-4 h-4" />
                            <span>{tr('बड़ा देखें', 'دیکھیں', 'View Full')}</span>
                          </div>
                        </div>
                      ) : (
                        <div className="h-20 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 flex flex-col items-center justify-center text-slate-400 text-xs bg-white dark:bg-slate-900">
                          <FileText className="w-5 h-5 mb-0.5 text-slate-400" />
                          <span className="text-[11px]">{tr('पीछे का भाग संलग्न नहीं है', 'پیچھے کا حصہ منسلک نہیں', 'No Back Document')}</span>
                        </div>
                      )}

                      <label className="block w-full py-2 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:border-emerald-600 text-slate-700 dark:text-slate-200 text-xs font-semibold text-center cursor-pointer transition-colors">
                        <input
                          type="file"
                          accept="image/*"
                          className="sr-only"
                          onChange={handleAadhaarBackUpload}
                          disabled={uploadingAadhaarBack}
                        />
                        {uploadingAadhaarBack ? (
                          <span className="flex items-center justify-center gap-1.5 text-emerald-600 font-bold">
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            {tr('अपलोड हो रहा है...', 'اپلوڈ ہو رہا ہے...', 'Uploading...')}
                          </span>
                        ) : (
                          <span className="flex items-center justify-center gap-1.5">
                            <UploadCloud className="w-3.5 h-3.5 text-emerald-600" />
                            {aadhaarBackUrl
                              ? tr('पीछे का भाग बदलें', 'تبدیل کریں', 'Replace Back')
                              : tr('पीछे का भाग अपलोड करें', 'اپلوڈ کریں', 'Upload Back')}
                          </span>
                        )}
                      </label>
                    </div>
                  </div>
                </div>

                {/* Female Member Monthly Fee Toggle (Default: No) */}
                <div className="p-3.5 rounded-2xl border border-pink-200 dark:border-pink-800/60 bg-pink-50/50 dark:bg-pink-950/20 flex items-center justify-between gap-4">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                        {tr('महिला सदस्य मासिक शुल्क (₹50/माह)', 'خاتون رکن ماہانہ فیس (₹50/ماہ)', 'Female Monthly Fee (₹50/month)')}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${monthlyPayment === 'yes'
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                          : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                          }`}
                      >
                        {monthlyPayment === 'yes'
                          ? tr('हाँ (Yes)', 'ہاں (Yes)', 'Yes')
                          : tr('नहीं (No)', 'نہیں (No)', 'No')}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {tr(
                        'क्या इस महिला सदस्य का ₹50/माह नियमित मासिक शुल्क चालू रखना है? (डिफ़ॉल्ट: नहीं)',
                        'کیا اس خاتون رکن کی ₹50 ماہانہ فیس آن رکھنی ہے؟ (ڈیفالٹ: نہیں)',
                        'Enable regular ₹50/month welfare fee tracking for this female member (Default: No).'
                      )}
                    </p>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={monthlyPayment === 'yes'}
                    onClick={() => setMonthlyPayment((prev) => (prev === 'yes' ? 'no' : 'yes'))}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none ${monthlyPayment === 'yes' ? 'bg-emerald-600' : 'bg-slate-300 dark:bg-slate-700'
                      }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition duration-200 ${monthlyPayment === 'yes' ? 'translate-x-5' : 'translate-x-0'
                        }`}
                    />
                  </button>
                </div>
              </div>

              {/* STEP 2: REGISTRATION FEE (₹50) */}
              <div className="space-y-4 pt-2">
                <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
                  <h4 className="font-extrabold text-xs uppercase tracking-wider text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                    <CreditCard className="w-4 h-4" />
                    <span>{tr('2. पंजीकरण शुल्क भुगतान (₹50)', '2. رجسٹریشن فیس کی ادائیگی (₹50)', '2. Registration Fee Payment (₹50)')}</span>
                  </h4>
                  <div className="text-right">
                    <span className="text-xs font-black text-white px-3 py-1 rounded-full" style={{ background: '#0c4a2b' }}>
                      ₹{feeAmount} Fee
                    </span>
                  </div>
                </div>

                {/* Payment Method Selector */}
                <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  {!editingMember && (
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('Razorpay')}
                      className={`py-2 px-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1 ${paymentMethod === 'Razorpay'
                        ? 'bg-white dark:bg-slate-900 text-[#0c4a2b] dark:text-emerald-400 shadow-sm'
                        : 'text-slate-600 dark:text-slate-400'
                        }`}
                    >
                      <CreditCard className="w-3.5 h-3.5 shrink-0" />
                      <span>{tr('ऑनलाइन (Razorpay)', 'آن لائن (Razorpay)', 'Razorpay')}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('UPI')}
                    className={`py-2 px-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${editingMember ? 'col-span-1' : ''} ${paymentMethod === 'UPI'
                      ? 'bg-white dark:bg-slate-900 text-[#0c4a2b] dark:text-emerald-400 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                      }`}
                  >
                    {tr('UPI / QR स्कैन', 'UPI / QR اسکین', 'UPI / QR')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('Bank Transfer')}
                    className={`py-2 px-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${editingMember ? 'col-span-2' : ''} ${paymentMethod === 'Bank Transfer'
                      ? 'bg-white dark:bg-slate-900 text-[#0c4a2b] dark:text-emerald-400 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                      }`}
                  >
                    {tr('बैंक ट्रांसफर', 'بینک اکاؤنٹ', 'Bank Transfer')}
                  </button>
                </div>

                {/* Razorpay / QR Code / Bank Info Box */}
                {paymentMethod === 'Razorpay' && !editingMember ? (
                  <div
                    className="p-5 rounded-2xl text-center space-y-2.5 text-white shadow-md"
                    style={{ background: 'linear-gradient(135deg, #0c2b1d 0%, #081a12 100%)', border: '1px solid rgba(200,168,75,0.3)' }}
                  >
                    <p className="text-2xl font-black text-white">₹{feeAmount}</p>
                    <p className="text-xs font-bold text-amber-300">
                      {tr('₹50 शुल्क का ऑनलाइन भुगतान करें', '₹50 فیس آن لائن ادا کریں', 'Pay ₹50 Registration Fee Online')}
                    </p>
                    <p className="text-[11px] text-slate-300">
                      {tr(
                        'UPI, डेबिट/क्रेडिट कार्ड या नेटबैंकिंग से तुरंत भुगतान करें — UTR या स्क्रीनशॉट अपलोड करने की आवश्यकता नहीं।',
                        'UPI، کارڈ یا نیٹ بینکنگ سے فوری ادائیگی کریں — UTR یا اسکرین شاٹ کی ضرورت نہیں۔',
                        'Pay via UPI, Card, or NetBanking — no manual UTR or screenshot required.'
                      )}
                    </p>
                    {verifiedRazorpay && (
                      <div className="p-2.5 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-xs font-bold text-emerald-200">
                        ✓ {tr('भुगतान सत्यापित:', 'ادائیگی تصدیق شدہ:', 'Payment Verified:')} {verifiedRazorpay.paymentId}
                      </div>
                    )}
                  </div>
                ) : paymentMethod === 'UPI' ? (
                  <div
                    className="p-5 rounded-2xl text-center space-y-3 text-white shadow-md"
                    style={{ background: 'linear-gradient(135deg, #0c2b1d 0%, #081a12 100%)', border: '1px solid rgba(200,168,75,0.3)' }}
                  >
                    <div className="bg-white rounded-2xl shadow-lg inline-block w-[180px] aspect-square overflow-hidden border-2 border-white relative">
                      {accountDetails?.qr_code_url ? (
                        <img
                          src={accountDetails.qr_code_url}
                          alt="MFCT Trust QR Code"
                          className="w-full h-full object-cover scale-[1.46] pointer-events-none select-none"
                          style={{ objectPosition: 'center 50%' }}
                        />
                      ) : (
                        <QrCode className="w-32 h-32 mx-auto text-slate-900 p-2" />
                      )}
                    </div>
                    <div>
                      <p className="text-xs font-bold text-amber-300">
                        {tr('₹50 शुल्क का भुगतान करें', '₹50 فیس ادا کریں', 'Pay ₹50 Registration Fee')}
                      </p>
                      <p className="text-[11px] text-slate-300 mt-0.5">
                        {tr('Google Pay, PhonePe, Paytm या BHIM UPI द्वारा स्कैन करें', 'Google Pay, PhonePe, Paytm سے اسکین کریں', 'Scan with PhonePe, Google Pay, Paytm or any BHIM UPI app')}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div
                    className="p-4 rounded-2xl space-y-2 text-xs text-white shadow-md"
                    style={{ background: 'linear-gradient(135deg, #0c2b1d 0%, #081a12 100%)', border: '1px solid rgba(200,168,75,0.3)' }}
                  >
                    {[
                      { label: tr('खाताधारक का नाम:', 'کھاتہ دار کا نام:', 'Account Holder:'), val: accountDetails?.account_holder_name || 'Mohammad Faeem Charitable Trust', copyKey: 'name' },
                      { label: tr('बैंक का नाम:', 'بینک کا نام:', 'Bank Name:'), val: accountDetails?.bank_name || 'HDFC Bank', copyKey: 'bank' },
                      { label: tr('खाता संख्या:', 'اکاؤنٹ نمبر:', 'Account Number:'), val: accountDetails?.account_number || 'N/A', copyKey: 'acc' },
                      { label: tr('IFSC कोड:', 'آئی ایف ایس سی کوڈ:', 'IFSC Code:'), val: accountDetails?.ifsc_code || 'N/A', copyKey: 'ifsc' },
                    ].map((item) => (
                      <div key={item.copyKey} className="flex justify-between items-center pb-1.5 border-b border-amber-900/40 last:border-0 last:pb-0">
                        <span className="text-slate-300 font-medium">{item.label}</span>
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-bold text-amber-300">{item.val}</span>
                          <button
                            type="button"
                            onClick={() => copyToClipboard(item.val, item.copyKey)}
                            className="p-1 hover:bg-white/10 rounded transition-colors cursor-pointer"
                          >
                            {copiedKey === item.copyKey ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-amber-200" />}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {(!(!editingMember && paymentMethod === 'Razorpay')) && (
                  <>
                    {/* 12-Digit UTR */}
                    <div className="space-y-1.5">
                      <label className="font-bold text-slate-700 dark:text-slate-300">
                        {tr('12 अंकों का बैंक UTR / संदर्भ संख्या *', '12 ہندسوں کا UTR / ریفرنس نمبر *', '12-Digit Bank UTR / Reference No *')}
                      </label>
                      <input
                        type="text"
                        required={!editingMember}
                        value={paymentUtr}
                        onChange={(e) => setPaymentUtr(e.target.value)}
                        placeholder={tr('उदा. 420199381029', 'مثال: 420199381029', 'e.g. 420199381029')}
                        className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono font-bold text-sm text-slate-900 dark:text-white outline-none focus:border-emerald-600 transition-all"
                      />
                    </div>

                    {/* Screenshot Upload */}
                    <div className="space-y-1.5">
                      <label className="font-bold text-slate-700 dark:text-slate-300">
                        {tr('भुगतान रसीद / स्क्रीनशॉट (अनिवार्य) *', 'ادائیگی رسید / اسکرین شاٹ (لازمی) *', 'Payment Screenshot Proof (Mandatory) *')}
                      </label>
                      <div className="flex items-center gap-3">
                        {paymentScreenshotUrl ? (
                          <div className="relative w-14 h-14 rounded-xl overflow-hidden border border-emerald-500 shrink-0">
                            <img src={paymentScreenshotUrl} alt="Receipt Preview" className="w-full h-full object-cover" />
                            <button
                              type="button"
                              onClick={() => setPaymentScreenshotUrl('')}
                              className="absolute top-0.5 right-0.5 bg-rose-600 text-white p-0.5 rounded-full"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        ) : null}

                        <label className="flex-1 border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-emerald-500 rounded-2xl p-3 text-center cursor-pointer transition-colors bg-slate-50 dark:bg-slate-800/50">
                          <input
                            type="file"
                            accept="image/*"
                            className="sr-only"
                            onChange={handleScreenshotUpload}
                            disabled={uploadingScreenshot}
                          />
                          {uploadingScreenshot ? (
                            <div className="flex items-center justify-center gap-2 text-emerald-600 font-bold">
                              <Loader2 className="w-4 h-4 animate-spin" />
                              <span>{tr('रसीद अपलोड हो रही है...', 'رسید اپلوڈ ہو رہی ہے...', 'Uploading receipt...')}</span>
                            </div>
                          ) : (
                            <div className="flex items-center justify-center gap-2 text-slate-600 dark:text-slate-400 font-semibold">
                              <UploadCloud className="w-4 h-4 text-emerald-600" />
                              <span>{paymentScreenshotUrl ? tr('स्क्रीनशॉट बदलें', 'رسید تبدیل کریں', 'Change Screenshot') : tr('स्क्रीनशॉट अपलोड करें', 'اسکرین شاٹ اپلوڈ کریں', 'Upload Payment Screenshot')}</span>
                            </div>
                          )}
                        </label>
                      </div>
                    </div>
                  </>
                )}
              </div>

              {/* Form Actions */}
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="py-2.5 px-5 rounded-xl font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  {tr('रद्द करें', 'منسوخ کریں', 'Cancel')}
                </button>
                <button
                  type="submit"
                  disabled={submitting || uploadingPhoto || uploadingScreenshot || uploadingAadhaarFront || uploadingAadhaarBack}
                  className="mfct-btn-gold py-2.5 px-6 rounded-xl font-bold flex items-center gap-2 cursor-pointer shadow-lg disabled:opacity-50"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>{tr('सहेज रहे हैं...', 'محفوظ کیا جا رہا ہے...', 'Saving...')}</span>
                    </>
                  ) : (
                    <span>
                      {editingMember
                        ? tr('अपडेट करें', 'اپ ڈیٹ کریں', 'Update Member')
                        : paymentMethod === 'Razorpay' && !verifiedRazorpay
                          ? tr('₹50 भुगतान करें व सदस्य जोड़ें', '₹50 ادا کریں اور شامل کریں', 'Pay ₹50 & Enroll Member')
                          : tr('महिला सदस्य जोड़ें (₹50)', 'شامل کریں (₹50)', 'Enroll Member (₹50)')}
                    </span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Lightbox / Document Preview Modal */}
      {previewImage && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-fade-in">
          <div className="relative max-w-3xl w-full bg-slate-950 rounded-3xl border border-slate-800 overflow-hidden shadow-2xl flex flex-col max-h-[90vh]">
            <div className="p-4 bg-slate-900 border-b border-slate-800 flex items-center justify-between text-white text-xs font-bold">
              <span className="truncate pr-4">{previewImage.title}</span>
              <div className="flex items-center gap-2">
                <a
                  href={previewImage.url}
                  target="_blank"
                  rel="noreferrer"
                  className="p-1.5 hover:bg-white/10 rounded-lg text-slate-300 hover:text-white"
                  title="Open original in new tab"
                >
                  <ExternalLink className="w-4 h-4" />
                </a>
                <button
                  onClick={() => setPreviewImage(null)}
                  className="p-1.5 hover:bg-white/10 rounded-lg text-slate-300 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto p-4 flex items-center justify-center bg-black/50 min-h-[300px]">
              <img
                src={previewImage.url}
                alt={previewImage.title}
                className="max-h-[75vh] w-auto max-w-full object-contain rounded-xl"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
