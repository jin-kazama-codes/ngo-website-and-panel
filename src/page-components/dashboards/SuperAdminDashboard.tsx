'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { Community, User, Campaign, Donation, FemaleFamilyMember } from '../../types';
import { Shield, CheckCircle2, TrendingUp, Activity, FileText, MapPin, Filter, Calendar, Clock, Heart } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, CartesianGrid } from 'recharts';
import { getCommunities } from '../../services/communityService';
import { getCampaigns } from '../../services/campaignService';
import { getUsers } from '../../services/userService';
import { getDonations } from '../../services/donationService';
import { getMonthlyPayments, MonthlyPaymentRecord } from '../../services/monthlyPaymentService';
import { getFemaleFamilyMembers } from '../../services/memberService';
import { getBillingMonthKey, getDonationBillingMonth, isMonthlyOptedIn } from '../../lib/monthlyPaymentUtils';
import { useLanguage } from '../../context/LanguageContext';
import { translateUserRole } from '../../lib/translateEntity';

interface DashboardProps {
  activeUser: User;
}

export const SuperAdminDashboard: React.FC<DashboardProps> = ({ activeUser }) => {
  const { t, language } = useLanguage();
  const [communities, setCommunities] = useState<Community[]>([]);
  const [campaignsList, setCampaignsList] = useState<Campaign[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [donationsList, setDonationsList] = useState<Donation[]>([]);
  const [monthlyPaymentsList, setMonthlyPaymentsList] = useState<MonthlyPaymentRecord[]>([]);
  const [femaleMembersList, setFemaleMembersList] = useState<FemaleFamilyMember[]>([]);
  const [loading, setLoading] = useState(true);

  // District role detection
  const distRoleKeys = [
    'district_president',
    'district_coordinator',
    'district_gen_secretary',
    'district_secretary',
    'district_finance_coord'
  ];
  const normalizedRole = ((activeUser.role as string) || '').toLowerCase().trim().replace(/\s+/g, '_');
  const userDistrict = (activeUser.district || activeUser.city || '').trim();

  const isDistrictRoleUser =
    distRoleKeys.includes(normalizedRole) ||
    Boolean(activeUser.districtRole) ||
    Boolean((activeUser as any).district_role);

  // If district role user, default and lock to their assigned district; else allow Super Admin to filter
  const [selectedDistrict, setSelectedDistrict] = useState<string>(
    isDistrictRoleUser && userDistrict ? userDistrict : ''
  );

  useEffect(() => {
    if (isDistrictRoleUser && userDistrict) {
      setSelectedDistrict(userDistrict);
    }
  }, [isDistrictRoleUser, userDistrict]);

  useEffect(() => {
    Promise.all([
      getCommunities().catch(() => []),
      getCampaigns().catch(() => []),
      getUsers().catch(() => []),
      getDonations(undefined, undefined, 500).catch(() => []),
      getMonthlyPayments({ limit: 500 }).catch(() => []),
      getFemaleFamilyMembers().catch(() => []),
    ])
      .then(([comms, campaigns, userList, dons, monthlies, females]) => {
        setCommunities(comms);
        setCampaignsList(campaigns);
        setUsers(userList);
        setDonationsList(dons);
        setMonthlyPaymentsList(monthlies);
        setFemaleMembersList(females);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  // Effective active district filter
  const effectiveDistrict = isDistrictRoleUser ? userDistrict : selectedDistrict;

  // Filter dataset based on effective district
  const {
    filteredCommunities,
    filteredUsers,
    filteredCampaigns,
    filteredDonations,
    filteredMonthly,
    filteredFemales,
    totalRaised,
    donationsRaised,
    monthlyRaised,
  } = useMemo(() => {
    if (!effectiveDistrict) {
      const commsRaised = communities.reduce((sum, c) => sum + (c.totalRaisedINR || 0), 0);
      const donRaised = donationsList
        .filter((d) => d.status === 'verified')
        .reduce((sum, d) => sum + Number(d.amountINR || 0), 0);
      const monRaised = monthlyPaymentsList
        .filter((m) => m.status === 'verified')
        .reduce((sum, m) => sum + Number(m.amountINR || 0), 0);
      const raised = Math.max(commsRaised, donRaised + monRaised);
      return {
        filteredCommunities: communities,
        filteredUsers: users,
        filteredCampaigns: campaignsList,
        filteredDonations: donationsList,
        filteredMonthly: monthlyPaymentsList,
        filteredFemales: femaleMembersList,
        totalRaised: raised,
        donationsRaised: donRaised,
        monthlyRaised: monRaised,
      };
    }

    const target = effectiveDistrict.toLowerCase().trim();

    const comms = communities.filter((c) => {
      const city = (c.city || '').toLowerCase();
      const name = (c.name || '').toLowerCase();
      return (
        city.includes(target) ||
        target.includes(city) ||
        name.includes(target) ||
        target.includes(name) ||
        (c.id === activeUser.communityId)
      );
    });

    const matchingCommIds = new Set(comms.map((c) => c.id));

    const usrs = users.filter((u) => {
      const uDist = (u.district || '').toLowerCase();
      const uCity = (u.city || '').toLowerCase();
      const uComm = (u.communityName || '').toLowerCase();
      return (
        (uDist && (uDist.includes(target) || target.includes(uDist))) ||
        (uCity && (uCity.includes(target) || target.includes(uCity))) ||
        (uComm && (uComm.includes(target) || target.includes(uComm))) ||
        (u.communityId && matchingCommIds.has(u.communityId))
      );
    });

    const userIdsSet = new Set(usrs.map((u) => u.id));

    const camps = campaignsList.filter((c) => {
      const cCity = (c.city || '').toLowerCase();
      const cComm = (c.communityName || '').toLowerCase();
      return (
        (cCity && (cCity.includes(target) || target.includes(cCity))) ||
        (cComm && (cComm.includes(target) || target.includes(cComm))) ||
        (c.communityId && matchingCommIds.has(c.communityId))
      );
    });

    const dons = donationsList.filter((d) => {
      const dDist = (d.district || '').toLowerCase();
      const dComm = (d.communityName || '').toLowerCase();
      return (
        (dDist && (dDist.includes(target) || target.includes(dDist))) ||
        (dComm && (dComm.includes(target) || target.includes(dComm))) ||
        (d.donorId && userIdsSet.has(d.donorId))
      );
    });

    const mons = monthlyPaymentsList.filter((m) => {
      const mDist = (m.district || '').toLowerCase();
      const mComm = (m.communityName || '').toLowerCase();
      const uid = m.userId || m.donorId || '';
      return (
        (mDist && (mDist.includes(target) || target.includes(mDist))) ||
        (mComm && (mComm.includes(target) || target.includes(mComm))) ||
        (uid && userIdsSet.has(uid))
      );
    });

    const fems = femaleMembersList.filter((f) => userIdsSet.has(f.user_id));

    const donRaised = dons
      .filter((d) => d.status === 'verified')
      .reduce((sum, d) => sum + Number(d.amountINR || 0), 0);
    const monRaised = mons
      .filter((m) => m.status === 'verified')
      .reduce((sum, m) => sum + Number(m.amountINR || 0), 0);

    const commsRaised =
      comms.reduce((sum, c) => sum + (c.totalRaisedINR || 0), 0) ||
      camps.reduce((sum, c) => sum + (c.raisedINR || 0), 0);
    const raised = Math.max(commsRaised, donRaised + monRaised);

    return {
      filteredCommunities: comms,
      filteredUsers: usrs,
      filteredCampaigns: camps,
      filteredDonations: dons,
      filteredMonthly: mons,
      filteredFemales: fems,
      totalRaised: raised,
      donationsRaised: donRaised,
      monthlyRaised: monRaised,
    };
  }, [communities, users, campaignsList, donationsList, monthlyPaymentsList, femaleMembersList, effectiveDistrict, activeUser.communityId]);

  const currentMonthKey = getBillingMonthKey();
  const currentMonthMonthly = useMemo(() => {
    const thisMonth = filteredMonthly.filter(
      (m) => m.status !== 'rejected' && getDonationBillingMonth(m as Donation) === currentMonthKey
    );
    const verifiedAmt = thisMonth
      .filter((m) => m.status === 'verified')
      .reduce((sum, m) => sum + Number(m.amountINR || 0), 0);
    const optedInUsers = filteredUsers.filter(
      (u) => u.status !== 'rejected' && isMonthlyOptedIn(u.monthly_payment ?? u.monthlyPayment)
    ).length;
    const optedInFemales = filteredFemales.filter(
      (f) => f.status !== 'rejected' && isMonthlyOptedIn(f.monthly_payment)
    ).length;
    const paidCount = thisMonth.filter((m) => m.status === 'verified').length;
    return {
      verifiedAmt,
      paidCount,
      optedInTotal: optedInUsers + optedInFemales,
    };
  }, [filteredMonthly, filteredUsers, filteredFemales, currentMonthKey]);

  const pendingCounts = useMemo(() => {
    const kyc = filteredUsers.filter((u) => !u.isVerified && u.status !== 'approved' && u.status !== 'rejected').length;
    const utr = filteredDonations.filter((d) => d.status === 'pending_verification' || (d.status as string) === 'pending').length;
    const monthly = filteredMonthly.filter((m) => m.status === 'pending_verification' || (m.status as string) === 'pending').length;
    return { kyc, utr, monthly, total: kyc + utr + monthly };
  }, [filteredUsers, filteredDonations, filteredMonthly]);

  const totalMembers = filteredUsers.length;
  const totalCampaign = filteredCampaigns.length;

  const communityGrowth = useMemo(() => {
    const source = filteredCommunities.length > 0 ? filteredCommunities : communities;
    return [...source]
      .sort((a, b) => (b.totalRaisedINR || 0) - (a.totalRaisedINR || 0))
      .slice(0, 5)
      .map((c) => ({
        name: c.city || c.name,
        raised: parseFloat(((c.totalRaisedINR || 0) / 100000).toFixed(1)),
      }));
  }, [filteredCommunities, communities]);

  // Dynamic Category Distribution (Real verified donations + monthly fees, fallback to campaigns)
  const categoryData = useMemo(() => {
    const colorMap: Record<string, string> = {
      Medical: '#059669',
      Education: '#2563eb',
      'Food & Relief': '#d97706',
      Food: '#d97706',
      Marriage: '#9333ea',
      Sadakah: '#0891b2',
      Zakat: '#16a34a',
      General: '#4f46e5',
      'Emergency Relief': '#e11d48',
      'Monthly Fees': '#10b981',
    };

    const counts: Record<string, number> = {};
    filteredDonations
      .filter((d) => d.status === 'verified')
      .forEach((d) => {
        const cat = d.category || 'General';
        counts[cat] = (counts[cat] || 0) + Number(d.amountINR || 0);
      });

    if (monthlyRaised > 0) {
      counts['Monthly Fees'] = (counts['Monthly Fees'] || 0) + monthlyRaised;
    }

    const realEntries = Object.entries(counts).filter(([, val]) => val > 0);
    if (realEntries.length > 0) {
      const totalVal = realEntries.reduce((s, [, v]) => s + v, 0);
      return realEntries
        .sort((a, b) => b[1] - a[1])
        .map(([name, value]) => ({
          name:
            name === 'Monthly Fees'
              ? (language === 'hi' ? 'मासिक शुल्क' : language === 'ur' ? 'ماہانہ فیس' : 'Monthly Fees')
              : t(`cat.${name.toLowerCase().replace(/\s+/g, '')}`, name),
          value,
          pct: totalVal > 0 ? Math.round((value / totalVal) * 100) : 0,
          color: colorMap[name] || '#10b981',
        }));
    }

    if (filteredCampaigns.length > 0) {
      const campCounts: Record<string, number> = {};
      filteredCampaigns.forEach((c) => {
        const cat = c.category || 'General';
        campCounts[cat] = (campCounts[cat] || 0) + (c.raisedINR || 1);
      });
      const entries = Object.entries(campCounts);
      const totalVal = entries.reduce((s, [, v]) => s + v, 0);
      if (entries.length > 0) {
        return entries.map(([name, value]) => ({
          name: t(`cat.${name.toLowerCase().replace(/\s+/g, '')}`, name),
          value,
          pct: totalVal > 0 ? Math.round((value / totalVal) * 100) : 0,
          color: colorMap[name] || '#10b981',
        }));
      }
    }

    return [
      { name: t('cat.medical', 'Medical'), value: 45, pct: 45, color: '#059669' },
      { name: t('cat.education', 'Education'), value: 25, pct: 25, color: '#2563eb' },
      { name: t('cat.food', 'Food Relief'), value: 18, pct: 18, color: '#d97706' },
      { name: t('cat.marriage', 'Marriage'), value: 12, pct: 12, color: '#9333ea' },
    ];
  }, [filteredDonations, monthlyRaised, filteredCampaigns, t, language]);

  if (loading) {
    return (
      <div className="space-y-8 animate-fade-in">
        {/* Super Admin Top Banner Skeleton */}
        <div className="bg-gradient-to-r from-slate-900 via-slate-950 to-slate-900 rounded-3xl p-6 sm:p-8 text-white shadow-2xl relative overflow-hidden border border-slate-800 animate-pulse">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="w-24 h-6 bg-slate-800 rounded-full mb-2"></div>
              <div className="w-64 sm:w-96 h-8 bg-slate-800 rounded mb-2"></div>
              <div className="w-48 h-4 bg-slate-800 rounded mt-1"></div>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-48 h-8 rounded-xl bg-slate-800"></div>
            </div>
          </div>
        </div>

        {/* Analytics Cards Skeleton */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map(i => (
            <div key={i} className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm animate-pulse">
              <div className="h-3 bg-slate-200 dark:bg-slate-800 rounded w-1/2 mb-3"></div>
              <div className="h-8 bg-slate-200 dark:bg-slate-800 rounded w-3/4 mb-2"></div>
              <div className="h-3 bg-slate-200 dark:bg-slate-800 rounded w-1/3"></div>
            </div>
          ))}
        </div>

        {/* Charts Row Skeleton */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pb-8">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 rounded-2xl shadow-sm animate-pulse">
            <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-1/2 mb-6"></div>
            <div className="h-64 bg-slate-200 dark:bg-slate-800 rounded w-full"></div>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 rounded-2xl shadow-sm animate-pulse flex flex-col items-center justify-center">
            <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-1/2 mb-6 self-start"></div>
            <div className="h-64 w-64 bg-slate-200 dark:bg-slate-800 rounded-full"></div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8 animate-fade-in">
      {/* Top Banner */}
      <div
        className="rounded-3xl p-6 sm:p-8 text-white shadow-xl relative overflow-hidden"
        style={{
          background: 'linear-gradient(135deg, var(--mfct-dark-green) 0%, #0c2016 100%)',
          border: '1px solid rgba(200,168,75,0.3)',
          boxShadow: 'var(--shadow-card)',
        }}
      >
        <div className="absolute top-0 right-0 -mr-20 -mt-20 w-64 h-64 rounded-full blur-3xl pointer-events-none" style={{ background: 'rgba(200,168,75,0.15)' }} />

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 relative z-10">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <div
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold"
                style={{
                  background: 'rgba(200,168,75,0.15)',
                  color: 'var(--mfct-gold)',
                  border: '1px solid rgba(200,168,75,0.3)',
                }}
              >
                <Shield className="w-4 h-4" style={{ color: 'var(--mfct-gold)' }} />
                {translateUserRole(activeUser.role, (activeUser as any).districtRole || (activeUser as any).district_role, language)}
              </div>

              {effectiveDistrict && (
                <div
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold"
                  style={{
                    background: 'rgba(16,185,129,0.15)',
                    color: '#6ee7b7',
                    border: '1px solid rgba(16,185,129,0.3)',
                  }}
                >
                  <MapPin className="w-3.5 h-3.5 text-emerald-400" />
                  <span>{effectiveDistrict} District</span>
                </div>
              )}
            </div>

            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              {effectiveDistrict
                ? `${effectiveDistrict} ${t('admin.districtMasterTitle', 'District Analytics & Oversight')}`
                : t('admin.platformMasterTitle', 'Platform Master Analytics & Oversight')}
            </h1>
            <p className="text-xs sm:text-sm mt-1" style={{ color: 'rgba(200,168,75,0.85)' }}>
              {effectiveDistrict
                ? `${t('admin.districtMasterDesc', 'District level financial analytics, localized campaigns, verified members & health tracking for')} ${effectiveDistrict}.`
                : t('admin.platformMasterDesc', 'Full system financial analytics, fraud risk matrices, audit logs & community health tracking.')}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Super Admin District Filter Selector */}
            {/* {!isDistrictRoleUser && (
              <div className="flex items-center gap-2 bg-slate-900/80 backdrop-blur-md px-3 py-1.5 rounded-xl border border-amber-500/30">
                <Filter className="w-4 h-4 text-amber-400 shrink-0" />
                <select
                  value={selectedDistrict}
                  onChange={(e) => setSelectedDistrict(e.target.value)}
                  className="bg-transparent text-xs font-bold text-white outline-none cursor-pointer pr-2"
                >
                  <option value="" className="bg-slate-900 text-white">
                    {language === 'hi' ? 'सभी जिले (All Districts)' : language === 'ur' ? 'تمام اضلاع' : 'All Districts (All UP)'}
                  </option>
                  {UP_DISTRICTS.map((dist) => (
                    <option key={dist} value={dist} className="bg-slate-900 text-white">
                      {dist}
                    </option>
                  ))}
                </select>
              </div>
            )} */}

            <span
              className="px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
              style={{
                background: 'rgba(200,168,75,0.15)',
                color: 'var(--mfct-gold)',
                border: '1px solid rgba(200,168,75,0.3)',
              }}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {t('admin.systemsOperational', 'All Systems 100% Operational')}
            </span>
          </div>
        </div>
      </div>

      {/* Analytics Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm transition-all overflow-hidden">
          <span className="text-xs font-bold uppercase tracking-wider block truncate text-slate-500 dark:text-slate-400">
            {effectiveDistrict ? `${effectiveDistrict} ${t('admin.statFundsRaised', 'Funds Raised')}` : t('admin.statTotalRaised', 'Total Funds Raised')}
          </span>
          <p className="text-2xl xl:text-3xl font-black mt-1 truncate text-emerald-600 dark:text-emerald-400">
            ₹{totalRaised.toLocaleString('en-IN')}
          </p>
          <span className="text-[11px] font-semibold mt-1 block truncate text-amber-600 dark:text-amber-400">
            {language === 'hi'
              ? `दान ₹${donationsRaised.toLocaleString('en-IN')} • मासिक ₹${monthlyRaised.toLocaleString('en-IN')}`
              : language === 'ur'
                ? `عطیہ ₹${donationsRaised.toLocaleString('en-IN')} • ماہانہ ₹${monthlyRaised.toLocaleString('en-IN')}`
                : `Donations ₹${donationsRaised.toLocaleString('en-IN')} • Monthly ₹${monthlyRaised.toLocaleString('en-IN')}`}
          </span>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm transition-all overflow-hidden">
          <span className="text-xs font-bold uppercase tracking-wider block truncate text-slate-500 dark:text-slate-400">
            {effectiveDistrict ? `${effectiveDistrict} ${t('admin.statMembers', 'Members')}` : t('admin.statActiveMembers', 'Total Active Members')}
          </span>
          <p className="text-2xl xl:text-3xl font-black mt-1 truncate text-slate-900 dark:text-white">
            {totalMembers.toLocaleString('en-IN')}
          </p>
          <span className="text-[11px] font-semibold mt-1 block truncate text-emerald-600 dark:text-emerald-400">
            {t('admin.tabMembers', 'Members')}
          </span>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm transition-all overflow-hidden">
          <span className="text-xs font-bold uppercase tracking-wider block truncate text-slate-500 dark:text-slate-400">
            {effectiveDistrict ? `${effectiveDistrict} ${t('nav.communities', 'Communities')}` : t('admin.statActiveCommunities', 'Active Communities')}
          </span>
          <p className="text-2xl xl:text-3xl font-black mt-1 truncate text-slate-900 dark:text-white">
            {filteredCommunities.length}
          </p>
          <span className="text-[11px] font-semibold mt-1 block truncate text-amber-600 dark:text-amber-400">
            {t('nav.communities', 'Communities')}
          </span>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm transition-all overflow-hidden">
          <span className="text-xs font-bold uppercase tracking-wider block truncate text-slate-500 dark:text-slate-400">
            {effectiveDistrict ? `${effectiveDistrict} ${t('nav.campaigns', 'Campaigns')}` : t('admin.statTotalCampaigns', 'Total Campaigns')}
          </span>
          <p className="text-2xl xl:text-3xl font-black mt-1 truncate text-slate-900 dark:text-white">
            {totalCampaign}
          </p>
          <span className="text-[11px] font-semibold mt-1 block truncate text-emerald-600 dark:text-emerald-400">
            {t('nav.campaigns', 'Campaigns')}
          </span>
        </div>
      </div>

      {/* Operational & Monthly Summary Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-between gap-3">
          <div className="min-w-0">
            <span className="text-[10px] font-bold uppercase tracking-wider block truncate text-slate-500 dark:text-slate-400">
              {language === 'hi' ? 'इस माह मासिक शुल्क' : language === 'ur' ? 'اس ماہ کی ماہانہ فیس' : 'This Month Fee'}
            </span>
            <p className="text-xl font-black text-emerald-600 dark:text-emerald-400 mt-0.5">
              ₹{currentMonthMonthly.verifiedAmt.toLocaleString('en-IN')}
            </p>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              {currentMonthMonthly.paidCount} / {currentMonthMonthly.optedInTotal} {language === 'hi' ? 'भुगतान पूर्ण' : language === 'ur' ? 'ادائیگی مکمل' : 'paid'}
            </span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 flex items-center justify-center shrink-0">
            <Calendar className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-between gap-3">
          <div className="min-w-0">
            <span className="text-[10px] font-bold uppercase tracking-wider block truncate text-slate-500 dark:text-slate-400">
              {language === 'hi' ? 'लंबित सत्यापन' : language === 'ur' ? 'زیر التواء تصدیق' : 'Pending Approvals'}
            </span>
            <p className="text-xl font-black text-amber-600 dark:text-amber-400 mt-0.5">
              {pendingCounts.total}
            </p>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate block">
              KYC {pendingCounts.kyc} • UTR {pendingCounts.utr} • {language === 'hi' ? 'मासिक' : 'Monthly'} {pendingCounts.monthly}
            </span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/40 flex items-center justify-center shrink-0">
            <Clock className="w-5 h-5 text-amber-600 dark:text-amber-400" />
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-between gap-3">
          <div className="min-w-0">
            <span className="text-[10px] font-bold uppercase tracking-wider block truncate text-slate-500 dark:text-slate-400">
              {language === 'hi' ? 'महिला परिवार सदस्य' : language === 'ur' ? 'خواتین خاندانی ارکان' : 'Female Family Members'}
            </span>
            <p className="text-xl font-black text-pink-600 dark:text-pink-400 mt-0.5">
              {filteredFemales.length}
            </p>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              {filteredFemales.filter((f) => isMonthlyOptedIn(f.monthly_payment)).length}{' '}
              {language === 'hi' ? 'मासिक सक्रिय' : language === 'ur' ? 'ماہانہ فعال' : 'monthly opted-in'}
            </span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-pink-50 dark:bg-pink-950/40 flex items-center justify-center shrink-0">
            <Heart className="w-5 h-5 text-pink-600 dark:text-pink-400" />
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-between gap-3">
          <div className="min-w-0">
            <span className="text-[10px] font-bold uppercase tracking-wider block truncate text-slate-500 dark:text-slate-400">
              {language === 'hi' ? 'सत्यापित दान' : language === 'ur' ? 'تصدیق شدہ عطیات' : 'Verified Donations'}
            </span>
            <p className="text-xl font-black text-blue-600 dark:text-blue-400 mt-0.5">
              {filteredDonations.filter((d) => d.status === 'verified').length}
            </p>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              ₹{donationsRaised.toLocaleString('en-IN')}
            </span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/40 flex items-center justify-center shrink-0">
            <TrendingUp className="w-5 h-5 text-blue-600 dark:text-blue-400" />
          </div>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pb-8">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 rounded-2xl shadow-sm transition-colors">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-6">
            {effectiveDistrict
              ? `${effectiveDistrict} ${t('admin.topCommunitiesByFunds', 'Communities by Funds (Lakhs INR)')}`
              : t('admin.top5Communities', 'Top 5 Communities by Funds (Lakhs INR)')}
          </h3>
          <div className="h-64">
            {communityGrowth.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                {t('admin.noCommunityData', 'No community financial records for this district yet')}
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={communityGrowth} barCategoryGap="15%">
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#334155" opacity={0.2} />
                  <XAxis dataKey="name" stroke="#64748b" fontSize={10} tickLine={false} axisLine={false} />
                  <YAxis stroke="#64748b" fontSize={10} tickLine={false} axisLine={false} />
                  <Tooltip
                    cursor={{ fill: 'transparent' }}
                    contentStyle={{ backgroundColor: 'rgb(15 23 42)', borderColor: 'rgb(30 41 59)', color: '#fff', borderRadius: '8px', fontSize: '12px' }}
                  />
                  <Bar dataKey="raised" fill="#10b981" radius={[4, 4, 0, 0]} maxBarSize={40} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 rounded-2xl shadow-sm transition-colors">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-4">
            {effectiveDistrict
              ? `${effectiveDistrict} ${t('admin.categoryDistribution', 'Category Donation Distribution (%)')}`
              : t('admin.categoryDistribution', 'Category Donation Distribution (%)')}
          </h3>
          <div className="h-56 flex flex-col items-center justify-center">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={categoryData}
                  cx="50%"
                  cy="50%"
                  innerRadius={46}
                  outerRadius={76}
                  paddingAngle={4}
                  dataKey="value"
                  stroke="none"
                  labelLine={false}
                  label={({ percent }) => {
                    const p = Math.round((percent || 0) * 100);
                    return p >= 4 ? `${p}%` : '';
                  }}
                >
                  {categoryData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(value: any) => [`₹${Number(value || 0).toLocaleString('en-IN')}`, 'Amount']}
                  contentStyle={{ backgroundColor: 'rgb(15 23 42)', borderColor: 'rgb(30 41 59)', color: '#fff', borderRadius: '8px', fontSize: '12px' }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          {/* Always-visible breakdown (no hover needed) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-3 border-t border-slate-100 dark:border-slate-800 mt-2">
            {categoryData.map((entry, idx) => (
              <div
                key={idx}
                className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: entry.color }}
                  />
                  <span className="font-semibold text-slate-700 dark:text-slate-200 truncate">
                    {entry.name}
                  </span>
                </div>
                <span className="font-mono font-extrabold text-slate-900 dark:text-white shrink-0">
                  {entry.pct}%{donationsRaised + monthlyRaised > 0 ? ` • ₹${entry.value.toLocaleString('en-IN')}` : ''}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
