'use client';

import React, { useState, useEffect, useRef } from 'react';
import { UserRole, User, Campaign, Donation, DistrictRoleKey } from '../../types';
import { getDonations } from '../../services/donationService';
import { useLanguage } from '../../context/LanguageContext';
import { LanguageSelector } from '../../components/LanguageSelector';
import {
  LayoutDashboard,
  CreditCard,
  PlusCircle,
  Users,
  ShieldCheck,
  FileCheck,
  Award,
  Settings,
  LogOut,
  Menu,
  X,
  Bell,
  Search,
  ChevronRight,
  ChevronDown,
  Heart,
  UserCheck,
  Building2,
  Building,
  AlertTriangle,
  TrendingUp,
  FileText,
  QrCode,
  Sparkles,
  Shield,
  HelpCircle,
  ExternalLink,
  CheckCircle2,
  Clock,
  ArrowUpRight,
  HeartPulse,
  MessageSquareQuote,
  Sun,
  Moon,
  MessageSquare,
  Calendar,
  Network,
  MapPin,
  KeyRound,
  User as UserIcon,
  Copy,
  Check,
  AlertCircle,
  Video,
} from 'lucide-react';

import { KycUpdateModal } from '../../components/KycUpdateModal';
import { ChangePasswordModal } from '../../components/ChangePasswordModal';
import { isMonthlyOptedIn } from '../../lib/monthlyPaymentUtils';
import {
  disablePrimaryMonthlyAutopay,
  enablePrimaryMonthlyAutopay,
} from '../../lib/autopayClient';
import { isAutopayActiveStatus, RazorpayCheckoutError } from '../../lib/razorpayClient';
import type { DonateModalOptions } from '../../providers/AppStateProvider';

import { MemberDashboard } from '../dashboards/MemberDashboard';
import { CommunityAdminDashboard } from '../dashboards/CommunityAdminDashboard';
import { ExecutiveDashboard } from './KycTab';
import { SuperAdminDashboard } from '../dashboards/SuperAdminDashboard';
import { Communities } from './Communities';
import { MyDonationsTab } from './MyDonationsTab';
import { MonthlyPaymentsTab } from './MonthlyPaymentsTab';
import { MonthlyPaymentReminder } from '../../components/MonthlyPaymentReminder';
import { CampaignsTab } from './CampaignsTab';
import { CreateCampaignTab } from './CreateCampaignTab';
import { DistrictDashboard } from '../dashboards/DistrictDashboard';
import { CommunityMembersTab } from './CommunityMembersTab';

import { ManageGallery } from './ManageGallery';
import { VideoUploadTab } from './VideoUploadTab';
import { ManageTestimonials } from './ManageTestimonials';
import { ManageUsers } from './ManageUsers';
import { MyCommunityTab } from './MyCommunityTab';
import { UtrAuditTab } from './UtrAuditTab';
import { FinancialAnalyticsTab } from './FinancialAnalyticsTab';
import { ContactMessagesTab } from './ContactMessagesTab';
import { AccountDetailsTab } from './AccountDetailsTab';
import { NomineeDetailsTab } from './NomineeDetailsTab';
import { MemberBankDetailsTab } from './MemberBankDetailsTab';
import { FemaleMembersTab } from './FemaleMembersTab';
import { MeetingsTab } from './MeetingsTab';
import { TeamTab } from './TeamTab';
import { DistrictCommitteeTab } from './DistrictCommitteeTab';
import { STANDARD_DISTRICTS } from '../../data/districtsData';

import { getUsers } from '../../services/userService';
import { label } from 'motion/react-client';




interface AdminPanelProps {
  currentRole: UserRole;
  onRoleChange: (role: UserRole) => void;
  activeUser: User;
  campaignsList: Campaign[];
  onOpenDonate: (
    campaign?: Campaign,
    amount?: number,
    category?: 'Zakat',
    options?: DonateModalOptions
  ) => void;
  onOpenRegister: () => void;
  onOpenMembershipCard: () => void;
  onSelectDonationReceipt: (donation: Donation) => void;
  onNavigateToWebsite: () => void;
  onLogout?: () => void;
  handleCampaignCreated?: (camp: Campaign) => void;
}

export const AdminPanel: React.FC<AdminPanelProps> = ({
  currentRole,
  onRoleChange,
  activeUser,
  campaignsList,
  onOpenDonate,
  onOpenRegister,
  onOpenMembershipCard,
  onSelectDonationReceipt,
  onNavigateToWebsite,
  onLogout,
  handleCampaignCreated,
}) => {
  const [activeTab, setActiveTab] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('adminActiveTab') || 'overview';
    }
    return 'overview';
  });

  const [editingCampaign, setEditingCampaign] = useState<Campaign | undefined>(undefined);
  const [desktopSidebarExpanded, setDesktopSidebarExpanded] = useState<boolean>(true);
  const [mobileNavOpen, setMobileNavOpen] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchFocused, setSearchFocused] = useState<boolean>(false);
  const [allUsers, setAllUsers] = useState<User[]>([]);
  const [allDonations, setAllDonations] = useState<Donation[]>([]);
  const searchRef = useRef<HTMLDivElement>(null);
  const [aidRequested, setAidRequested] = useState<boolean>(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState<boolean>(false);
  const [kycUpdateOpen, setKycUpdateOpen] = useState<boolean>(false);
  const [changePasswordOpen, setChangePasswordOpen] = useState<boolean>(false);
  const [updatingMonthly, setUpdatingMonthly] = useState<boolean>(false);
  const [membershipIdCopyStatus, setMembershipIdCopyStatus] = useState<'copied' | 'error' | null>(null);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    if (typeof window !== 'undefined') {
      const savedTheme = localStorage.getItem('adminTheme');
      if (savedTheme === 'dark' || savedTheme === 'light') return savedTheme;
    }
    return 'light';
  });

  const [globalDistrictFilter, setGlobalDistrictFilter] = useState<string>('All Districts');

  const handleCopyMembershipId = async () => {
    if (!activeUser.membershipId) return;

    try {
      await navigator.clipboard.writeText(activeUser.membershipId);
      setMembershipIdCopyStatus('copied');
    } catch (error) {
      console.error('Failed to copy membership ID:', error);
      setMembershipIdCopyStatus('error');
    }

    window.setTimeout(() => setMembershipIdCopyStatus(null), 2000);
  };

  const selectTab = (tabId: string) => {
    setActiveTab(tabId);
    setMobileNavOpen(false);
  };

  useEffect(() => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('adminTheme', theme);
      localStorage.setItem('adminActiveTab', activeTab);
    }
  }, [theme, activeTab]);

  // Load users + donations for global search
  useEffect(() => {
    getUsers().then(setAllUsers).catch(() => { });
    getDonations().then(setAllDonations).catch(() => { });
  }, []);

  // Close search dropdown on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  // Auto-close mobile nav on resize to desktop
  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth >= 1024) {
        setMobileNavOpen(false);
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Compute search results
  const q = searchQuery.toLowerCase().trim();
  const matchedCampaigns = q.length >= 2
    ? campaignsList.filter(c =>
      c.title.toLowerCase().includes(q) ||
      c.city.toLowerCase().includes(q) ||
      c.category.toLowerCase().includes(q)
    ).slice(0, 5)
    : [];
  const matchedUsers = q.length >= 2
    ? allUsers.filter(u =>
      u.name?.toLowerCase().includes(q) ||
      u.email?.toLowerCase().includes(q) ||
      u.communityName?.toLowerCase().includes(q)
    ).slice(0, 4)
    : [];
  const matchedDonations = q.length >= 2
    ? allDonations.filter(d =>
      d.utrNumber?.toLowerCase().includes(q) ||
      d.donorName?.toLowerCase().includes(q) ||
      d.campaignTitle?.toLowerCase().includes(q)
    ).slice(0, 4)
    : [];
  const hasResults = matchedCampaigns.length > 0 || matchedUsers.length > 0 || matchedDonations.length > 0;
  const showDropdown = searchFocused && q.length >= 2;

  const { t, isHindi, language } = useLanguage();

  const isUserMonthlyOn = isMonthlyOptedIn(
    activeUser?.monthly_payment ?? activeUser?.monthlyPayment
  );
  const isUserAutopayActive = isAutopayActiveStatus(
    activeUser?.autopayStatus ?? activeUser?.autopay_status
  );

  const handleToggleUserMonthly = async () => {
    if (!activeUser?.id || updatingMonthly) return;
    setUpdatingMonthly(true);
    try {
      if (!isUserMonthlyOn) {
        await enablePrimaryMonthlyAutopay({ user: activeUser });
      } else {
        const subId = (activeUser.razorpaySubscriptionId ?? activeUser.razorpay_subscription_id ?? '').trim();
        if (isUserAutopayActive || subId) {
          const confirmed = window.confirm(
            language === 'hi'
              ? 'क्या आप ₹100/माह का ऑटो-पे (AutoPay) बंद करना चाहते हैं?'
              : language === 'ur'
                ? 'کیا آپ ₹100/ماہ آٹو پے بند کرنا چاہتے ہیں؟'
                : 'Cancel automatic ₹100/month AutoPay?'
          );
          if (!confirmed) {
            setUpdatingMonthly(false);
            return;
          }
        }
        await disablePrimaryMonthlyAutopay({ user: activeUser });
      }
    } catch (err: any) {
      if (!(err instanceof RazorpayCheckoutError && err.code === 'CANCELLED')) {
        window.alert(err?.message || 'Failed to update monthly AutoPay.');
      }
    } finally {
      setUpdatingMonthly(false);
    }
  };

  const displayName = (activeUser.name || 'User').replace(/\s*\([^)]*\)/g, '').trim() || 'User';
  const userStatus = activeUser.status || (activeUser.isVerified ? 'approved' : 'pending');
  const isApproved = userStatus === 'approved';

  // ─── Resolve District Role vs Primary System Role ───────────────────────
  // Note: For district posts, user.role remains 'member', while the specific
  // district assignment is stored in activeUser.district_role (or districtRole).
  // Therefore, district feature access MUST check district_role, not compare role!
  const distRoleKeys: DistrictRoleKey[] = [
    'district_president',
    'district_coordinator',
    'district_gen_secretary',
    'district_secretary',
    'district_finance_coord',
    'community_admin'

  ];

  // Extract district role from activeUser.district_role (or districtRole / role fallback)
  const rawDistrictRole = (activeUser.district_role || activeUser.districtRole || (activeUser.role as string) || '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '_');

  let effectiveDistrictRole: DistrictRoleKey | null = null;
  if (rawDistrictRole === 'district_president' || rawDistrictRole.includes('president')) {
    effectiveDistrictRole = 'district_president';
  } else if (rawDistrictRole === 'district_coordinator' || rawDistrictRole.includes('coordinator')) {
    effectiveDistrictRole = 'district_coordinator';
  } else if (rawDistrictRole === 'district_gen_secretary' || rawDistrictRole.includes('gen_sec') || rawDistrictRole.includes('general')) {
    effectiveDistrictRole = 'district_gen_secretary';
  } else if (rawDistrictRole === 'district_secretary' || rawDistrictRole.includes('secretary')) {
    effectiveDistrictRole = 'district_secretary';
  } else if (rawDistrictRole === 'district_finance_coord' || rawDistrictRole.includes('finance')) {
    effectiveDistrictRole = 'district_finance_coord';
  }
  if (rawDistrictRole === 'community_admin') {
    effectiveDistrictRole = 'community_admin';
  }

  // Also support explicit preview / currentRole if passed
  const rawCurrentRole = ((currentRole as string) || '').toLowerCase().trim().replace(/\s+/g, '_');
  const previewDistrictRole = distRoleKeys.find((k) => k === rawCurrentRole || rawCurrentRole.includes(k.replace('district_', ''))) || null;

  // Determine normalizedRole for sidebar menus & feature access:
  // - System admins (super_admin, executive_admin, community_admin) are determined by activeUser.role
  // - District roles are determined by district_role, NOT by comparing role!
  let normalizedRole: UserRole = 'member';
  if (activeUser.role === 'super_admin') {
    normalizedRole = 'super_admin';
  } else if (activeUser.role === 'executive_admin') {
    normalizedRole = 'executive_admin';
  } else if (effectiveDistrictRole) {
    // User is a designated district team officer via district_role
    normalizedRole = effectiveDistrictRole;
  } else if (previewDistrictRole) {
    normalizedRole = previewDistrictRole;
  } else {
    normalizedRole = 'member';
  }

  // Role metadata for badge styling
  const roleBadges: Record<UserRole, { label: string; color: string; icon: React.ReactNode }> = {
    member: { label: t('admin.memberDonor', 'Member'), color: 'bg-emerald-100 text-emerald-800 border-emerald-300', icon: <Heart className="w-3.5 h-3.5" style={{ color: 'var(--mfct-gold)' }} /> },
    team_member: { label: t('admin.teamMember', 'Team Member'), color: 'bg-teal-100 text-teal-800 border-teal-300', icon: <Users className="w-3.5 h-3.5" style={{ color: 'var(--mfct-gold)' }} /> },
    community_admin: { label: t('admin.commAdmin', 'Community Admin'), color: 'bg-blue-100 text-blue-800 border-blue-300', icon: <Users className="w-3.5 h-3.5" style={{ color: 'var(--mfct-gold)' }} /> },
    executive_admin: { label: t('admin.execAdmin', 'Executive Officer'), color: 'bg-purple-100 text-purple-800 border-purple-300', icon: <UserCheck className="w-3.5 h-3.5" style={{ color: 'var(--mfct-gold)' }} /> },
    super_admin: { label: t('admin.superAdmin', 'Super Admin'), color: 'bg-slate-800 text-white border-slate-700', icon: <Shield className="w-3.5 h-3.5" style={{ color: 'var(--mfct-gold)' }} /> },
    district_president: {
      label: language === 'hi' ? 'जिला अध्यक्ष' : language === 'ur' ? 'ضلعی صدر' : 'District President',
      color: 'bg-amber-100 text-amber-900 border-amber-300',
      icon: <Award className="w-3.5 h-3.5 text-amber-600" />
    },
    district_coordinator: {
      label: language === 'hi' ? 'जिला संयोजक' : language === 'ur' ? 'ضلعی کوآरڈینیٹر' : 'District Coordinator',
      color: 'bg-emerald-100 text-emerald-900 border-emerald-300',
      icon: <Award className="w-3.5 h-3.5 text-emerald-600" />
    },
    district_gen_secretary: {
      label: language === 'hi' ? 'जिला महासचिव / संगठन प्रभारी' : language === 'ur' ? 'ضلعی جنرل سیکرٹری / انچارج تنظیم' : 'District General Secretary',
      color: 'bg-purple-100 text-purple-900 border-purple-300',
      icon: <Award className="w-3.5 h-3.5 text-purple-600" />
    },
    district_secretary: {
      label: language === 'hi' ? 'जिला सचिव' : language === 'ur' ? 'ضلعی سیکرٹری' : 'District Secretary',
      color: 'bg-blue-100 text-blue-900 border-blue-300',
      icon: <Award className="w-3.5 h-3.5 text-blue-600" />
    },
    district_finance_coord: {
      label: language === 'hi' ? 'जिला वित्त समन्वयक' : language === 'ur' ? 'ضلعی فنانس کوآरڈینیٹر' : 'District Finance Coordinator',
      color: 'bg-orange-100 text-orange-900 border-orange-300',
      icon: <Award className="w-3.5 h-3.5 text-orange-600" />
    },
  };

  const isSuperOrExecGroup =
    normalizedRole === 'super_admin' ||
    normalizedRole === 'executive_admin';

  const isCommunityGroup = normalizedRole === 'community_admin';
  const isDistrictRole =
    normalizedRole === 'district_president' ||
    normalizedRole === 'district_coordinator' ||
    normalizedRole === 'district_gen_secretary' ||
    normalizedRole === 'district_secretary' ||
    normalizedRole === 'district_finance_coord';

  // Build menu items dynamically based on exact role responsibility (Image 1 specifications)
  const getSidebarMenus = () => {
    let commonMenus: { id: string; label: string; icon: any }[] = [
      { id: 'overview', label: t('admin.tabOverview', 'Dashboard Overview'), icon: LayoutDashboard },
    ];

    if (!isSuperOrExecGroup) {
      commonMenus.push({
        id: 'my_donations',
        label: t('admin.tabDonations', 'My Donations Receipts'),
        icon: CreditCard,
      });
      commonMenus.push({
        id: 'monthly_payments',
        label: t('admin.tabMonthlyPayments', 'Monthly Payment'),
        icon: Calendar,
      });
      commonMenus.push({
        id: 'nominee_details',
        label: t('admin.tabNominee', 'Nominee Details'),
        icon: UserCheck,
      });
      commonMenus.push({
        id: 'member_bank_details',
        label: t('admin.tabMemberBank', 'Bank Account Details'),
        icon: Building,
      });
      commonMenus.push({
        id: 'female_family_members',
        label: t('admin.tabFemaleMembers', 'Female Family Members'),
        icon: Heart,
      });
    }

    let roleMenus: { id: string; label: string; icon: any; badge?: string }[] = [];

    switch (normalizedRole) {

      // 01. SUPER ADMIN
      case 'super_admin':
        roleMenus = [
          { id: 'financial_analytics', label: t('admin.tabFinancialAnalytics', 'Financial Analytics'), icon: TrendingUp },
          { id: 'kyc_queue', label: t('admin.tabKycQueue', 'KYC Approvals'), icon: UserCheck },
          { id: 'utr_audit', label: t('admin.tabUtrAudit', 'UTR Payment Desk'), icon: ShieldCheck },
          { id: 'monthly_payments', label: t('admin.tabMonthlyPayments', 'Monthly Payment'), icon: Calendar },
          { id: 'campaigns', label: t('admin.tabCampaigns', 'Manage Campaigns'), icon: PlusCircle },
          { id: 'communities_manage', label: t('admin.tabCommunitiesManage', 'Manage Communities'), icon: Building2 },
          { id: 'users_manage', label: t('admin.tabUsersManage', 'Manage Users'), icon: Users },
          { id: 'teams_manage', label: t('admin.tabTeams', 'Block & City Teams'), icon: Network },
          { id: 'meetings_manage', label: t('admin.tabMeetings', 'Meetings & Minutes'), icon: Calendar },
          { id: 'video_upload', label: t('admin.tabVideoUpload', 'Video Upload'), icon: Video },
          { id: 'testimonials_manage', label: t('admin.tabTestimonialsManage', 'Impact Stories'), icon: MessageSquareQuote },
          { id: 'gallery_manage', label: t('admin.tabGalleryManage', 'Manage Gallery'), icon: Sparkles },
          { id: 'ContactMessageTab', label: t('admin.tabContactMessages', 'Contact Messages'), icon: MessageSquare },
          { id: 'account_details', label: t('admin.tabAccountDetails', 'Account Details'), icon: FileCheck },
          { id: 'nominee_details', label: t('admin.tabNominee', 'Nominee Details'), icon: UserCheck },
          { id: 'female_family_members', label: t('admin.tabFemaleMembers', 'Female Family Members'), icon: Heart },
        ];
        break;

      // 02. EXECUTIVE ADMIN
      case 'executive_admin':
        roleMenus = [
          { id: 'financial_analytics', label: t('admin.tabFinancialAnalytics', 'Financial Analytics'), icon: TrendingUp },
          { id: 'kyc_queue', label: t('admin.tabKycQueue', 'KYC Approvals'), icon: UserCheck },
          { id: 'utr_audit', label: t('admin.tabUtrAudit', 'UTR Payment Desk'), icon: ShieldCheck },
          { id: 'monthly_payments', label: t('admin.tabMonthlyPayments', 'Monthly Payment'), icon: Calendar },
          { id: 'campaigns', label: t('admin.tabCampaigns', 'Manage Campaigns'), icon: PlusCircle },
          { id: 'communities_manage', label: t('admin.tabCommunitiesManage', 'Manage Communities'), icon: Building2 },
          { id: 'users_manage', label: t('admin.tabUsersManage', 'Manage Users'), icon: Users },
          { id: 'teams_manage', label: t('admin.tabTeams', 'Block & City Teams'), icon: Network },
          { id: 'meetings_manage', label: t('admin.tabMeetings', 'Meetings & Minutes'), icon: Calendar },
          { id: 'video_upload', label: t('admin.tabVideoUpload', 'Video Upload'), icon: Video },
          { id: 'testimonials_manage', label: t('admin.tabTestimonialsManage', 'Impact Stories'), icon: MessageSquareQuote },
          { id: 'gallery_manage', label: t('admin.tabGalleryManage', 'Manage Gallery'), icon: Sparkles },
          { id: 'ContactMessageTab', label: t('admin.tabContactMessages', 'Contact Messages'), icon: MessageSquare },
          { id: 'account_details', label: t('admin.tabAccountDetails', 'Account Details'), icon: FileCheck },
          { id: 'nominee_details', label: t('admin.tabNominee', 'Nominee Details'), icon: UserCheck },
          { id: 'female_family_members', label: t('admin.tabFemaleMembers', 'Female Family Members'), icon: Heart },
        ];
        break;

      // 03. DISTRICT PRESIDENT 
      case 'district_president':
        roleMenus = [
          { id: 'district_committee', label: t('admin.tabDistrictCommittee', 'District Committee'), icon: Award },
          { id: 'communities_manage', label: t('admin.tabCommunitiesManage', 'Manage Communities'), icon: Building2 },
          { id: 'campaigns', label: t('admin.tabCampaigns', 'Manage Campaigns'), icon: PlusCircle },
          { id: 'teams_manage', label: t('admin.tabTeams', 'Block & City Teams'), icon: Network },
          { id: 'meetings_manage', label: t('admin.tabMeetings', 'Meetings & Minutes'), icon: Calendar },
          { id: 'community_members', label: t('admin.tabMembers', 'District Members'), icon: Users },
          { id: 'testimonials_manage', label: t('admin.tabTestimonialsManage', 'Impact Stories'), icon: MessageSquareQuote },
          { id: 'gallery_manage', label: t('admin.tabGalleryManage', 'Manage Gallery'), icon: Sparkles },
        ];
        break;

      // 04. DISTRICT COORDINATOR
      case 'district_coordinator':
        roleMenus = [
          { id: 'district_committee', label: t('admin.tabDistrictCommittee', 'District Committee'), icon: Award },
          { id: 'kyc_queue', label: t('admin.tabKycQueue', 'KYC Approvals'), icon: UserCheck },
          { id: 'community_members', label: t('admin.tabMembers', 'District Members'), icon: Users },
          { id: 'testimonials_manage', label: t('admin.tabTestimonialsManage', 'Impact Stories'), icon: MessageSquareQuote },
          { id: 'gallery_manage', label: t('admin.tabGalleryManage', 'Manage Gallery'), icon: Sparkles },
        ];
        break;

      // 05. DISTRICT GENERAL SECRETARY
      case 'district_gen_secretary':
        roleMenus = [
          { id: 'district_committee', label: t('admin.tabDistrictCommittee', 'District Committee'), icon: Award },
          { id: 'teams_manage', label: t('admin.tabTeams', 'Block & City Teams'), icon: Network },
          { id: 'community_members', label: t('admin.tabMembers', 'District Members'), icon: Users },
          { id: 'testimonials_manage', label: t('admin.tabTestimonialsManage', 'Impact Stories'), icon: MessageSquareQuote },
          { id: 'gallery_manage', label: t('admin.tabGalleryManage', 'Manage Gallery'), icon: Sparkles },
        ];
        break;

      // 06. DISTRICT SECRETARY
      case 'district_secretary':
        roleMenus = [
          { id: 'district_committee', label: t('admin.tabDistrictCommittee', 'District Committee'), icon: Award },
          { id: 'meetings_manage', label: t('admin.tabMeetings', 'Meetings & Minutes'), icon: Calendar },
          { id: 'community_members', label: t('admin.tabMembers', 'District Members'), icon: Users },
          { id: 'testimonials_manage', label: t('admin.tabTestimonialsManage', 'Impact Stories'), icon: MessageSquareQuote },
          { id: 'gallery_manage', label: t('admin.tabGalleryManage', 'Manage Gallery'), icon: Sparkles },
        ];
        break;

      // 07. DISTRICT FINANCE COORDINATOR
      case 'district_finance_coord':
        roleMenus = [
          { id: 'district_committee', label: t('admin.tabDistrictCommittee', 'District Committee'), icon: Award },
          { id: 'financial_analytics', label: t('admin.tabFinancialAnalytics', 'Financial Analytics'), icon: TrendingUp },
          { id: 'utr_audit', label: t('admin.tabUtrAudit', 'UTR Payment Desk'), icon: ShieldCheck },
          { id: 'community_members', label: t('admin.tabMembers', 'District Members'), icon: Users },
          { id: 'testimonials_manage', label: t('admin.tabTestimonialsManage', 'Impact Stories'), icon: MessageSquareQuote },
          { id: 'gallery_manage', label: t('admin.tabGalleryManage', 'Manage Gallery'), icon: Sparkles },
        ];
        break;

      // 08. COMMUNITY ADMIN
      case 'community_admin':
        roleMenus = [
          { id: 'community_hub', label: t('admin.tabCommunityHub', 'My Community'), icon: Building2 },
          { id: 'kyc_queue', label: t('admin.tabKycQueue', 'KYC Approvals'), icon: UserCheck },
          { id: 'campaigns', label: t('admin.tabCampaigns', 'Manage Campaigns'), icon: PlusCircle },
          { id: 'community_members', label: t('admin.tabMembers', 'Community Members'), icon: Users },
          { id: 'testimonials_manage', label: t('admin.tabTestimonialsManage', 'Impact Stories'), icon: MessageSquareQuote },
          { id: 'gallery_manage', label: t('admin.tabGalleryManage', 'Manage Gallery'), icon: Sparkles },
        ];
        break;

      // 09. MEMBER / DONOR
      default:
        roleMenus = [
          { id: 'community_hub', label: t('admin.tabCommunityHub', 'My Community'), icon: Building2 },
          { id: 'community_members', label: t('admin.tabMembers', 'Community Members'), icon: Users },
        ];
        break;
    }

    return { commonMenus, roleMenus };
  };

  const { commonMenus, roleMenus } = getSidebarMenus();

  // Automatically enforce active tab validity when role changes
  useEffect(() => {
    const validTabIds = [...commonMenus, ...roleMenus].map((m) => m.id);
    if (validTabIds.length > 0 && !validTabIds.includes(activeTab)) {
      setActiveTab(validTabIds[0]);
    }
  }, [normalizedRole]);

  const roleBadge = roleBadges[normalizedRole] || roleBadges.member;

  return (
    <div className={`h-screen max-h-screen overflow-hidden ${theme === 'dark' ? 'dark' : ''} flex flex-col font-sans`}
      style={{ background: theme === 'dark' ? '#0f1e17' : 'var(--mfct-warm-bg)', color: theme === 'dark' ? '#e2f0e8' : 'var(--mfct-text-dark)' }}
    >
      {/* Admin Panel Container */}
      <div className="flex flex-1 min-h-0 overflow-hidden relative">
        {/* Mobile Backdrop Overlay */}
        {mobileNavOpen && (
          <div
            onClick={() => setMobileNavOpen(false)}
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs z-40 lg:hidden animate-fade-in"
          />
        )}

        {/* SIDEBAR */}
        <aside
          className={`flex flex-col shrink-0 transition-all duration-300 fixed lg:sticky lg:top-0 h-full max-h-screen inset-y-0 left-0 z-50 
            ${mobileNavOpen ? 'translate-x-0 w-72 shadow-2xl' : '-translate-x-full'} 
            lg:translate-x-0 ${desktopSidebarExpanded ? 'lg:w-72' : 'lg:w-20'}
          `}
          style={{ background: 'var(--mfct-dark-green)', color: 'rgba(255,255,255,0.85)', borderRight: '1px solid rgba(200,168,75,0.2)' }}
        >
          {/* Brand & App Title */}
          <div className={`flex items-center transition-all ${desktopSidebarExpanded ? 'p-4 justify-between' : 'p-3 flex-col gap-2 justify-center'
            }`} style={{ borderBottom: '1px solid rgba(200,168,75,0.2)', background: 'rgba(0,0,0,0.2)' }}>
            <div className="flex items-center gap-3" title="MFCT Portal">
              <img
                src="/mfct-logo.png"
                alt="MFCT"
                className="w-9 h-9 rounded-full object-cover shadow-md shrink-0 cursor-pointer border border-[var(--mfct-gold)]"
              />
              {desktopSidebarExpanded && (
                <div className="min-w-0">
                  <h1 className="font-extrabold text-sm text-white leading-none truncate">MFCT Portal</h1>
                  <span className="text-[10px] font-bold uppercase tracking-wider block mt-0.5 truncate" style={{ color: 'rgba(200,168,75,0.7)' }}>
                    {language === 'en' ? 'Together for a Better Tomorrow' : language === 'hi' ? 'बेहतर कल के लिए साथ मिलकर' : 'بہتر کل کے لیے ساتھ مل کر'}
                  </span>
                </div>
              )}
            </div>

            {/* Desktop collapse toggle */}
            <button
              onClick={() => setDesktopSidebarExpanded(!desktopSidebarExpanded)}
              className="hidden lg:flex p-1.5 rounded-xl transition-colors cursor-pointer"
              style={{ color: 'rgba(200,168,75,0.6)' }}
              title={desktopSidebarExpanded ? t('admin.collapseSidebar', 'Collapse Sidebar') : t('admin.expandSidebar', 'Expand Sidebar')}
            >
              <ChevronRight className={`w-5 h-5 transition-transform duration-200 ${desktopSidebarExpanded ? 'rotate-180' : ''}`} />
            </button>

            {/* Mobile close button */}
            <button
              onClick={() => setMobileNavOpen(false)}
              className="lg:hidden p-1.5 rounded-xl transition-colors cursor-pointer"
              style={{ color: 'rgba(200,168,75,0.6)' }}
              title={t('common.close', 'Close')}
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Active Logged-in Role Display (Read-Only) */}
          {desktopSidebarExpanded ? (
            <div className="p-3 py-2.5" title={roleBadge.label} style={{ borderBottom: '1px solid rgba(200,168,75,0.15)', background: 'rgba(0,0,0,0.15)' }}>
              <span className="text-[10px] font-bold uppercase tracking-wider block mb-1" style={{ color: 'rgba(200,168,75,0.55)' }}>
                {effectiveDistrictRole
                  ? (language === 'hi' ? 'सक्रिय जिला पद' : language === 'ur' ? 'فعال ضلعی عہدہ' : 'Active District Role:')
                  : t('admin.activeRole', 'Active Logged-in Role:')
                }
              </span>
              <div className="w-full rounded-xl px-3 py-2 text-xs font-bold flex items-center gap-2 select-none" style={{ background: 'rgba(200,168,75,0.10)', border: '1px solid rgba(200,168,75,0.2)', color: '#fff' }}>
                {roleBadge.icon}
                <div className="min-w-0">
                  <span className="font-extrabold text-white block truncate">{roleBadge.label}</span>
                  {(activeUser.district || activeUser.city) && effectiveDistrictRole && (
                    <span className="text-[10px] text-amber-300 font-medium block truncate">
                      {activeUser.district || activeUser.city}
                    </span>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="hidden lg:flex p-2 justify-center" title={roleBadge.label} style={{ borderBottom: '1px solid rgba(200,168,75,0.15)' }}>
              <div className="w-9 h-9 rounded-xl flex items-center justify-center cursor-default" style={{ background: 'rgba(200,168,75,0.1)', border: '1px solid rgba(200,168,75,0.2)' }}>
                {roleBadge.icon}
              </div>
            </div>
          )}

          {desktopSidebarExpanded ? (
            <button
              type="button"
              onClick={handleCopyMembershipId}
              disabled={!activeUser.membershipId}
              title={membershipIdCopyStatus === 'error' ? t('common.copyFailed', 'Copy failed') : t('admin.copyMembershipId', 'Copy membership ID')}
              className="mx-3 mt-2 mb-1 w-[calc(100%-1.5rem)] rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-left transition-colors disabled:opacity-60"
              style={{ background: 'rgba(200,168,75,0.10)', border: '1px solid rgba(200,168,75,0.2)', color: '#fff' }}
              aria-label={t('admin.copyMembershipId', 'Copy membership ID')}
            >
              <span className="min-w-0">
                <span className="block text-[9px] font-bold uppercase tracking-wider" style={{ color: 'rgba(200,168,75,0.65)' }}>
                  {t('admin.membershipId', 'Membership ID')}
                </span>
                <span className="block truncate font-mono text-xs font-extrabold">
                  {activeUser.membershipId || t('admin.membershipIdUnavailable', 'Unavailable')}
                </span>
              </span>
              {membershipIdCopyStatus === 'copied' ? (
                <Check className="w-4 h-4 shrink-0 text-emerald-300" />
              ) : membershipIdCopyStatus === 'error' ? (
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-300" />
              ) : (
                <Copy className="w-4 h-4 shrink-0" style={{ color: 'var(--mfct-gold)' }} />
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={handleCopyMembershipId}
              disabled={!activeUser.membershipId}
              title={`${t('admin.copyMembershipId', 'Copy membership ID')}: ${activeUser.membershipId || t('admin.membershipIdUnavailable', 'Unavailable')}`}
              aria-label={t('admin.copyMembershipId', 'Copy membership ID')}
              className="hidden lg:flex mx-auto mt-2 mb-1 w-9 h-9 rounded-xl items-center justify-center transition-colors disabled:opacity-60"
              style={{ background: 'rgba(200,168,75,0.10)', border: '1px solid rgba(200,168,75,0.2)' }}
            >
              {membershipIdCopyStatus === 'copied' ? (
                <Check className="w-4 h-4 text-emerald-300" />
              ) : membershipIdCopyStatus === 'error' ? (
                <AlertCircle className="w-4 h-4 text-rose-300" />
              ) : (
                <Copy className="w-4 h-4" style={{ color: 'var(--mfct-gold)' }} />
              )}
            </button>
          )}

          {/* Sidebar Menu Items */}
          <div className="flex-1 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden p-2.5 space-y-3">
            {/* Common Navigation */}
            <div>
              <span className={`text-[10px] font-bold uppercase tracking-wider px-3 mb-1.5 block ${!desktopSidebarExpanded ? 'lg:hidden' : ''}`} style={{ color: 'rgba(200,168,75,0.5)' }}>
                {t('admin.mainPortal', 'Main Portal')}
              </span>
              <div className="space-y-1">
                {commonMenus.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;
                  return (
                    <React.Fragment key={item.id}>
                      <button
                        onClick={() => selectTab(item.id)}
                        title={item.label}
                        className={`w-full flex items-center ${desktopSidebarExpanded ? 'gap-3 px-3 py-2' : 'justify-center p-2.5'
                          } rounded-xl text-xs font-bold transition-all cursor-pointer`}
                        style={isActive ? {
                          background: 'var(--mfct-gold)', color: 'var(--mfct-dark-green)', borderLeft: '3px solid var(--mfct-gold-dark)'
                        } : {
                          color: 'rgba(255,255,255,0.75)'
                        }}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        {desktopSidebarExpanded && <span>{item.label}</span>}
                      </button>

                      {/* Digital ID Card placed below Overview and above My Donations Receipts */}
                      {item.id === 'overview' && (
                        <button
                          onClick={() => {
                            onOpenMembershipCard();
                            setMobileNavOpen(false);
                          }}
                          title={t('nav.myCard', 'Digital ID Card')}
                          className={`w-full flex items-center ${desktopSidebarExpanded ? 'gap-3 px-3 py-2' : 'justify-center p-2.5'
                            } rounded-xl text-xs font-bold cursor-pointer transition-all hover:bg-white/5`}
                          style={{ color: 'rgba(255,255,255,0.70)' }}
                        >
                          <QrCode className="w-4 h-4 shrink-0" style={{ color: 'var(--mfct-gold)' }} />
                          {desktopSidebarExpanded && <span>{t('nav.myCard', 'Digital ID Card')}</span>}
                        </button>
                      )}
                    </React.Fragment>
                  );
                })}
              </div>
            </div>

            {/* Role Specific Navigation */}
            <div>
              <span className={`text-[10px] font-bold uppercase tracking-wider px-3 mb-1.5 block ${!desktopSidebarExpanded ? 'lg:hidden' : ''}`} style={{ color: 'rgba(200,168,75,0.5)' }}>
                {t('admin.roleCapabilities', 'Role Capabilities')}
              </span>
              <div className="space-y-1">
                {roleMenus.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => selectTab(item.id)}
                      title={item.label}
                      className={`w-full flex items-center ${desktopSidebarExpanded ? 'justify-between px-3 py-2' : 'justify-center p-2.5'
                        } rounded-xl text-xs font-bold transition-all cursor-pointer`}
                      style={isActive ? {
                        background: 'var(--mfct-gold)', color: 'var(--mfct-dark-green)'
                      } : {
                        color: 'rgba(255,255,255,0.70)'
                      }}
                    >
                      <div className="flex items-center gap-3 truncate">
                        <Icon className="w-4 h-4 shrink-0" />
                        {desktopSidebarExpanded && <span className="truncate">{item.label}</span>}
                      </div>
                      {item.badge && desktopSidebarExpanded && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold shrink-0"
                          style={isActive ? { background: 'rgba(26,60,44,0.2)', color: 'var(--mfct-dark-green)' } : { background: 'rgba(200,168,75,0.15)', color: 'var(--mfct-gold)' }}
                        >
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Sidebar Footer - Exit to Public Website & Logout */}
          <div className="p-2.5 space-y-1.5" style={{ borderTop: '1px solid rgba(200,168,75,0.2)' }}>
            <button
              onClick={() => {
                onNavigateToWebsite();
                setMobileNavOpen(false);
              }}
              title={t('admin.backToWeb', 'Exit to Public Website')}
              className={`w-full flex items-center ${desktopSidebarExpanded ? 'justify-center gap-2 py-2 px-3' : 'justify-center p-2.5'
                } rounded-xl font-bold text-xs transition-all cursor-pointer`}
              style={{ background: 'rgba(200,168,75,0.10)', color: 'var(--mfct-gold)', border: '1px solid rgba(200,168,75,0.2)' }}
            >
              <ExternalLink className="w-4 h-4 shrink-0" />
              {desktopSidebarExpanded && <span>{t('admin.backToWeb', 'Exit to Public Website')}</span>}
            </button>

            {onLogout && (
              <button
                onClick={() => {
                  onLogout();
                  setMobileNavOpen(false);
                }}
                title={t('admin.logoutAccount', 'Logout Account')}
                className={`w-full flex items-center ${desktopSidebarExpanded ? 'justify-center gap-2 py-2 px-3' : 'justify-center p-2.5'
                  } rounded-xl font-bold text-xs transition-all cursor-pointer`}
                style={{ background: 'rgba(239,68,68,0.1)', color: '#f87171', border: '1px solid rgba(239,68,68,0.2)' }}
              >
                <LogOut className="w-4 h-4 shrink-0" />
                {desktopSidebarExpanded && <span>{t('admin.logoutAccount', 'Logout Account')}</span>}
              </button>
            )}

            {/* Current Active User Info */}
            <div
              title={`${activeUser.name} (${activeUser.communityName})`}
              className={`p-2 rounded-xl flex items-center cursor-default ${desktopSidebarExpanded ? 'gap-2.5' : 'justify-center'
                }`}
              style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(200,168,75,0.15)' }}
            >
              <img src={activeUser.avatar} alt={activeUser.name} className="w-7 h-7 rounded-full object-cover shrink-0" style={{ border: '2px solid var(--mfct-gold)' }} />
              {desktopSidebarExpanded && (
                <div className="overflow-hidden min-w-0">
                  <p className="font-bold text-xs text-white truncate">{activeUser.name}</p>
                  <p className="text-[10px] truncate" style={{ color: 'rgba(200,168,75,0.6)' }}>{activeUser.communityName}</p>
                </div>
              )}
            </div>
          </div>
        </aside>

        {/* MAIN ADMIN CONTENT AREA */}
        <div className="flex-1 flex flex-col min-w-0 h-full min-h-0 overflow-y-auto" style={{ background: theme === 'dark' ? '#0f1e17' : 'var(--mfct-warm-bg)' }}>
          {/* Topbar Header */}
          <header className="py-3.5 px-4 sm:px-6 sticky top-0 z-30 flex items-center justify-between gap-4" style={{ background: 'var(--mfct-dark-green)', borderBottom: '1px solid rgba(200,168,75,0.2)' }}>
            <div className="flex items-center gap-3">
              <button
                onClick={() => setMobileNavOpen(true)}
                className="lg:hidden p-2 rounded-xl transition-colors cursor-pointer"
                style={{ background: 'rgba(200,168,75,0.15)', color: 'var(--mfct-gold)' }}
              >
                <Menu className="w-5 h-5" />
              </button>

              <div ref={searchRef} className="relative hidden sm:block max-w-xs w-72">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" style={{ color: 'rgba(200,168,75,0.6)' }} />
                <input
                  type="text"
                  placeholder={t('admin.searchPlaceholder', 'Search campaigns, UTR or members...')}
                  value={searchQuery}
                  onChange={(e) => { setSearchQuery(e.target.value); setSearchFocused(true); }}
                  onFocus={() => setSearchFocused(true)}
                  className="w-full pl-9 pr-8 py-1.5 rounded-xl text-xs outline-none transition-all"
                  style={{ background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(200,168,75,0.25)', color: 'rgba(255,255,255,0.9)', }}
                />
                {searchQuery && (
                  <button
                    onClick={() => { setSearchQuery(''); setSearchFocused(false); }}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}

                {/* Search Results Dropdown */}
                {showDropdown && (
                  <div className="absolute top-full left-0 mt-1.5 w-[340px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-xl z-50 overflow-hidden max-h-[420px] overflow-y-auto">
                    {!hasResults ? (
                      <div className="p-4 text-center text-xs text-slate-400">
                        <Search className="w-5 h-5 mx-auto mb-2 opacity-40" />
                        No results for &quot;{searchQuery}&quot;
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100 dark:divide-slate-800">
                        {/* Campaigns */}
                        {matchedCampaigns.length > 0 && (
                          <div>
                            <p className="px-3 pt-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">Campaigns</p>
                            {matchedCampaigns.map(c => (
                              <button
                                key={c.id}
                                onClick={() => { setActiveTab('campaigns'); setSearchQuery(''); setSearchFocused(false); }}
                                className="w-full flex items-center gap-3 px-3 py-2 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors text-left"
                              >
                                <span className="w-7 h-7 rounded-lg bg-emerald-100 dark:bg-emerald-900/40 flex items-center justify-center shrink-0">
                                  <PlusCircle className="w-3.5 h-3.5 text-emerald-600" />
                                </span>
                                <div className="min-w-0">
                                  <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">{c.title}</p>
                                  <p className="text-[10px] text-slate-400 truncate">{c.category} • {c.city} • {c.status}</p>
                                </div>
                              </button>
                            ))}
                          </div>
                        )}

                        {/* Members */}
                        {matchedUsers.length > 0 && (
                          <div>
                            <p className="px-3 pt-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">Members</p>
                            {matchedUsers.map(u => (
                              <button
                                key={u.id}
                                onClick={() => {
                                  if (normalizedRole === 'super_admin' || normalizedRole === 'executive_admin') {
                                    setActiveTab('users_manage');
                                  } else {
                                    setActiveTab('community_members');
                                  }
                                  setSearchQuery('');
                                  setSearchFocused(false);
                                }}
                                className="w-full flex items-center gap-3 px-3 py-2 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors text-left"
                              >
                                <img
                                  src={u.avatar || 'https://via.placeholder.com/32'}
                                  alt={u.name}
                                  className="w-7 h-7 rounded-full object-cover shrink-0 ring-1 ring-emerald-400"
                                />
                                <div className="min-w-0">
                                  <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">{u.name}</p>
                                  <p className="text-[10px] text-slate-400 truncate">{u.email} • {u.communityName}</p>
                                </div>
                              </button>
                            ))}
                          </div>
                        )}

                        {/* UTR / Donations */}
                        {matchedDonations.length > 0 && (
                          <div>
                            <p className="px-3 pt-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">UTR / Payments</p>
                            {matchedDonations.map(d => (
                              <button
                                key={d.id}
                                onClick={() => { setActiveTab('utr_audit'); setSearchQuery(''); setSearchFocused(false); }}
                                className="w-full flex items-center gap-3 px-3 py-2 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors text-left"
                              >
                                <span className="w-7 h-7 rounded-lg bg-amber-100 dark:bg-amber-900/40 flex items-center justify-center shrink-0">
                                  <ShieldCheck className="w-3.5 h-3.5 text-amber-600" />
                                </span>
                                <div className="min-w-0">
                                  <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">{d.donorName} — ₹{d.amountINR?.toLocaleString('en-IN')}</p>
                                  <p className="text-[10px] text-slate-400 font-mono truncate">UTR: {d.utrNumber || 'N/A'} • {d.campaignTitle}</p>
                                </div>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Topbar Right Actions */}
            <div className="flex items-center gap-2.5 sm:gap-3">

              {/* Monthly ₹100 AutoPay Toggle Pill (next to Theme Switcher) */}
              <div
                className="flex items-center gap-2 px-2.5 py-1 rounded-full transition-colors"
                style={{
                  background: isUserMonthlyOn ? 'rgba(16,185,129,0.18)' : 'rgba(200,168,75,0.15)',
                  border: isUserMonthlyOn ? '1px solid rgba(16,185,129,0.45)' : '1px solid rgba(200,168,75,0.25)',
                }}
                title={
                  language === 'hi'
                    ? 'मासिक शुल्क (₹100/माह) AutoPay चालू/बंद करें'
                    : language === 'ur'
                      ? 'ماہانہ فیس (₹100/ماہ) AutoPay آن/آف کریں'
                      : 'Toggle Monthly Fee (₹100/mo) AutoPay'
                }
              >
                <Calendar
                  className="w-3.5 h-3.5 shrink-0"
                  style={{ color: isUserMonthlyOn ? '#6ee7b7' : 'var(--mfct-gold)' }}
                />
                <span className="text-[11px] font-bold text-white whitespace-nowrap hidden sm:inline">
                  {language === 'hi' ? 'मासिक ₹100' : language === 'ur' ? 'ماہانہ ₹100' : 'Monthly ₹100'}
                </span>
                <span className="text-[11px] font-bold text-white whitespace-nowrap sm:hidden">
                  ₹100
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={isUserMonthlyOn}
                  aria-label={language === 'hi' ? 'मासिक शुल्क टॉगल' : 'Toggle monthly fee'}
                  disabled={updatingMonthly}
                  onClick={handleToggleUserMonthly}
                  className={`relative inline-flex h-4 w-7 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors disabled:opacity-50 ${
                    isUserMonthlyOn ? 'bg-emerald-500' : 'bg-white/25'
                  }`}
                >
                  <span
                    className={`inline-block h-3 w-3 transform rounded-full bg-white shadow transition ${
                      isUserMonthlyOn ? 'translate-x-3' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {/* Theme Switcher */}
              <button
                onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}
                className="p-1.5 rounded-full transition-colors cursor-pointer"
                style={{ background: 'rgba(200,168,75,0.15)', color: 'var(--mfct-gold)', border: '1px solid rgba(200,168,75,0.2)' }}
                title="Toggle Theme"
              >
                {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
              </button>

              {/* Language Switcher in Admin Panel */}
              <LanguageSelector compact mode="admin" />

              {/* Profile Dropdown */}
              <div className="relative">
                <button
                  onClick={() => setProfileMenuOpen(!profileMenuOpen)}
                  className="flex items-center gap-2 pl-1 pr-2 py-1 rounded-full transition-colors cursor-pointer"
                  style={{ background: 'rgba(200,168,75,0.15)', border: '1px solid rgba(200,168,75,0.3)' }}
                >
                  <img
                    src={activeUser.avatar || 'https://via.placeholder.com/150'}
                    alt={activeUser.name}
                    className="w-7 h-7 rounded-full object-cover"
                    style={{ border: '2px solid var(--mfct-gold)' }}
                    onError={(e) => {
                      (e.target as HTMLImageElement).src = 'https://via.placeholder.com/150';
                    }}
                  />
                  <ChevronDown className="w-3.5 h-3.5" style={{ color: 'var(--mfct-gold)' }} />
                </button>

                {profileMenuOpen && (
                  <>
                    {/* Invisible overlay to catch clicks outside */}
                    <div
                      className="fixed inset-0 z-40"
                      onClick={() => setProfileMenuOpen(false)}
                    />
                    <div
                      className="absolute right-0 top-full mt-2 w-72 rounded-2xl shadow-2xl z-50 overflow-hidden animate-fade-in"
                      style={{
                        background: 'var(--mfct-dark-green)',
                        border: '1px solid rgba(200,168,75,0.35)',
                        boxShadow: '0 12px 32px rgba(0,0,0,0.4)',
                      }}
                    >
                      {/* Header Info with Role below email & smaller */}
                      <div className="p-3.5" style={{ borderBottom: '1px solid rgba(200,168,75,0.2)', background: 'rgba(0,0,0,0.25)' }}>
                        <p className="text-sm font-bold text-white truncate">{displayName}</p>
                        <p className="text-xs truncate font-medium mt-0.5" style={{ color: 'var(--mfct-gold)' }}>
                          {activeUser.email || activeUser.phone || 'info@mfcttrust.com'}
                        </p>

                        <div
                          className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium"
                          style={{
                            background: 'rgba(255,255,255,0.08)',
                            border: '1px solid rgba(200,168,75,0.25)',
                            color: '#ffffff',
                          }}
                        >
                          {roleBadge.icon}
                          <span className="font-semibold">{roleBadge.label}</span>
                          {(activeUser.district || activeUser.city) && effectiveDistrictRole && (
                            <span className="text-emerald-300 text-[10px] font-semibold">
                              ({activeUser.district || activeUser.city})
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Body Options */}
                      <div className="p-2.5 space-y-1">
                        {/* ID Card Link */}
                        {onOpenMembershipCard && (
                          <button
                            onClick={() => {
                              setProfileMenuOpen(false);
                              onOpenMembershipCard();
                            }}
                            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-white/90 hover:bg-white/10 hover:text-white transition-colors text-xs font-semibold text-left cursor-pointer"
                          >
                            <Shield className="w-4 h-4" style={{ color: 'var(--mfct-gold)' }} />
                            <span>{t('nav.myCard', 'View ID Card')}</span>
                          </button>
                        )}

                        {/* Edit Profile / KYC Link */}
                        <button
                          onClick={() => {
                            setProfileMenuOpen(false);
                            setKycUpdateOpen(true);
                          }}
                          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-white/90 hover:bg-white/10 hover:text-white transition-colors text-xs font-semibold text-left cursor-pointer"
                        >
                          {isApproved ? (
                            <>
                              <UserIcon className="w-4 h-4" style={{ color: 'var(--mfct-gold)' }} />
                              <span>{t('nav.editProfile', 'Edit Profile')}</span>
                            </>
                          ) : (
                            <>
                              <ShieldCheck className="w-4 h-4" style={{ color: 'var(--mfct-gold)' }} />
                              <span>{t('nav.kycUpdate', 'Update KYC Details')}</span>
                            </>
                          )}
                        </button>

                        {/* Change Password Link */}
                        <button
                          onClick={() => {
                            setProfileMenuOpen(false);
                            setChangePasswordOpen(true);
                          }}
                          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-white/90 hover:bg-white/10 hover:text-white transition-colors text-xs font-semibold text-left cursor-pointer"
                        >
                          <KeyRound className="w-4 h-4" style={{ color: 'var(--mfct-gold)' }} />
                          <span>{t('nav.changePassword', 'Change Password')}</span>
                        </button>

                        <div className="my-1 border-t" style={{ borderColor: 'rgba(200,168,75,0.15)' }} />

                        {/* Logout Button */}
                        {onLogout && (
                          <button
                            onClick={() => {
                              setProfileMenuOpen(false);
                              onLogout();
                            }}
                            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-rose-400 hover:bg-rose-950/50 hover:text-rose-300 transition-colors text-xs font-bold text-left cursor-pointer"
                          >
                            <LogOut className="w-4 h-4" />
                            <span>{t('nav.logout', 'Logout')}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>
          </header>

          {/* MAIN PAGE BODY */}
          <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto w-full">
            {/* 1. OVERVIEW TAB - Renders the selected Role Dashboard */}
            {activeTab === 'overview' && (
              <div>
                <div className="mb-6">
                  <MonthlyPaymentReminder
                    user={activeUser}
                    showPopupOnMount={true}
                    onPayPress={() => setActiveTab('monthly_payments')}
                  />
                </div>
                {normalizedRole === 'member' && (
                  <MemberDashboard
                    user={activeUser}
                    onOpenDonate={() => onOpenDonate()}
                    onOpenMonthlyPay={(preselectedTargetIds) =>
                      onOpenDonate(undefined, undefined, undefined, {
                        mode: 'monthly_fee',
                        preselectedTargetIds,
                      })
                    }
                    onNavigateTab={(tab) => selectTab(tab)}
                    onOpenMembershipCard={onOpenMembershipCard}
                    onSelectDonationReceipt={onSelectDonationReceipt}
                  />
                )}

                {isCommunityGroup && (
                  <CommunityAdminDashboard
                    activeUser={activeUser}
                    onNavigateTab={(tab) => setActiveTab(tab)}
                  />
                )}

                {isSuperOrExecGroup && (
                  <SuperAdminDashboard
                    activeUser={activeUser}
                  />
                )}

                {/* District Executive & Committee Workspace */}
                {isDistrictRole && (
                  <DistrictDashboard
                    activeUser={activeUser}
                    currentRole={normalizedRole}
                    scopedDistrict={activeUser.district || activeUser.city}
                    onNavigateTab={(tab) => setActiveTab(tab)}
                  />
                )}
              </div>
            )}

            {/* 2. MY DONATIONS TAB */}
            {activeTab === 'my_donations' && (
              <MyDonationsTab
                activeUser={activeUser}
                onOpenDonate={() => onOpenDonate()}
                onSelectDonationReceipt={onSelectDonationReceipt}
              />
            )}

            {/* 2b. MONTHLY PAYMENTS TAB */}
            {activeTab === 'monthly_payments' && (
              <MonthlyPaymentsTab
                activeUser={activeUser}
                currentRole={normalizedRole}
              />
            )}

            {/* 3. CAMPAIGNS MANAGEMENT TAB */}
            {activeTab === 'campaigns' && (
              <CampaignsTab
                campaignsList={
                  isSuperOrExecGroup || isDistrictRole || normalizedRole.startsWith('district_')
                    ? campaignsList
                    : isCommunityGroup
                      ? campaignsList.filter(c => c.communityId === activeUser.communityId)
                      : campaignsList.filter(c => c.createdBy === activeUser.id || c.communityId === activeUser.communityId)
                }
                activeUser={activeUser}
                currentRole={normalizedRole}
                onOpenCreateCampaign={(c) => {
                  setEditingCampaign(c);
                  setActiveTab('create_campaign');
                }}
              />
            )}

            {activeTab === 'create_campaign' && (
              <CreateCampaignTab
                onClose={() => {
                  setActiveTab('campaigns');
                  setEditingCampaign(undefined);
                }}
                onCreate={(newCamp) => {
                  if (handleCampaignCreated) handleCampaignCreated(newCamp);
                  setActiveTab('campaigns');
                  setEditingCampaign(undefined);
                }}
                initialCampaign={editingCampaign}
              />
            )}

            {/* 5. MEMBERS DIRECTORY TAB */}
            {activeTab === 'community_members' && (
              <CommunityMembersTab activeUser={activeUser} />
            )}

            {/* 6. FINANCIAL ANALYTICS & SYSTEM SETTINGS FALLBACK */}
            {activeTab === 'communities_manage' && (
              <Communities activeUser={activeUser} currentRole={normalizedRole} />
            )}
            {activeTab === 'users_manage' && <ManageUsers />}
            {activeTab === 'video_upload' && isSuperOrExecGroup && (
              <VideoUploadTab activeUser={activeUser} currentRole={normalizedRole} />
            )}
            {activeTab === 'gallery_manage' && <ManageGallery activeUser={activeUser} currentRole={normalizedRole} />}
            {activeTab === 'testimonials_manage' && <ManageTestimonials activeUser={activeUser} currentRole={normalizedRole} />}
            {activeTab === 'kyc_queue' && (
              <ExecutiveDashboard activeUser={activeUser} currentRole={normalizedRole} />
            )}

            {activeTab === 'financial_analytics' && (
              <FinancialAnalyticsTab activeUser={activeUser} currentRole={normalizedRole} />
            )}
            {activeTab === 'utr_audit' && (
              <UtrAuditTab
                activeUser={activeUser}
                currentRole={normalizedRole}
              />
            )}
            {activeTab === 'community_hub' && (
              <MyCommunityTab activeUser={activeUser} />
            )}
            {activeTab === 'contact_messages' && (
              <ContactMessagesTab />
            )}
            {activeTab === 'account_details' && isSuperOrExecGroup && (
              <AccountDetailsTab />
            )}
            {activeTab === 'nominee_details' && (
              <NomineeDetailsTab activeUser={activeUser} />
            )}
            {activeTab === 'member_bank_details' && (
              <MemberBankDetailsTab activeUser={activeUser} />
            )}
            {activeTab === 'female_family_members' && (
              <FemaleMembersTab
                activeUser={activeUser}
                onOpenMonthlyPay={(femaleMemberId) =>
                  onOpenDonate(undefined, undefined, undefined, {
                    mode: 'monthly_fee',
                    preselectedTargetIds: [femaleMemberId],
                  })
                }
              />
            )}
            {activeTab === 'meetings_manage' && (
              <MeetingsTab activeUser={activeUser} currentRole={normalizedRole} />
            )}
            {activeTab === 'teams_manage' && (
              <TeamTab activeUser={activeUser} currentRole={normalizedRole} />
            )}
            {activeTab === 'district_committee' && (
              <DistrictCommitteeTab
                activeUser={activeUser}
                currentRole={normalizedRole}
                scopedDistrict={isSuperOrExecGroup ? (globalDistrictFilter === 'All Districts' ? undefined : globalDistrictFilter) : (activeUser.district || activeUser.city)}
              />
            )}
          </div>
        </div>
      </div>
      {/* KYC / Edit Profile Modal */}
      {kycUpdateOpen && (
        <KycUpdateModal
          isOpen={kycUpdateOpen}
          onClose={() => setKycUpdateOpen(false)}
          user={activeUser}
          onUpdated={(updated) => {
            if (typeof window !== 'undefined') {
              try {
                const stored = localStorage.getItem('mfct_active_user');
                if (stored) {
                  const parsed = JSON.parse(stored);
                  localStorage.setItem('mfct_active_user', JSON.stringify({ ...parsed, ...updated }));
                }
              } catch { }
              window.location.reload();
            }
          }}
        />
      )}

      {/* Change Password Modal */}
      {changePasswordOpen && (
        <ChangePasswordModal
          isOpen={changePasswordOpen}
          onClose={() => setChangePasswordOpen(false)}
          user={activeUser}
        />
      )}
    </div>
  );
};
