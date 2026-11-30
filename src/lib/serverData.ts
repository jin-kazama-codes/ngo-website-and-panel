import { supabaseAdmin } from './supabaseAdmin';
import {
  AccountDetails,
  Campaign,
  Community,
  CommunityStory,
  Donation,
  Testimonial,
  VideoUpload,
} from '../types';
import {
  mapCampaignRow,
  mapEmergencyCampaignRow,
  sortCampaignsByLatest,
} from '../services/campaignService';
import { mapCommunityRow } from '../services/communityService';
import {
  mapDonationRow,
  sortDonationsByLatest,
} from '../services/donationService';
import type { GalleryPhoto } from '../services/galleryService';
import { filterHomeVideos, mapVideoRow } from '../services/videoService';
import { fetchVideoRowsFromSupabase } from './videoStore';

export interface PublicMemberRecord {
  id: string;
  name: string;
  email?: string;
  role: string;
  districtRole?: string;
  district_role?: string;
  district?: string;
  city?: string;
  communityId?: string;
  community_id?: string;
  communityName?: string;
  community_name?: string;
  membershipId?: string;
  membership_id?: string;
  status?: string;
  isVerified?: boolean;
  is_verified?: boolean;
  joinDate?: string;
  join_date?: string;
  created_at?: string;
  avatar?: string;
}

export interface HomeInitialData {
  campaigns: Campaign[];
  testimonials: Testimonial[];
  stories: CommunityStory[];
  recentDonations: Donation[];
  communities: Community[];
  totalMembersCount: number;
  accountDetails: AccountDetails[];
  videos?: VideoUpload[];
}

function hasServerCredentials(): boolean {
  return Boolean(
    process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY
  );
}

function sanitizeDonationForPublic(donation: Donation): Donation {
  return {
    ...donation,
    utrNumber: '',
    paymentScreenshotUrl: undefined,
    wakalahInformation: undefined,
  };
}

/**
 * Fetch campaigns on the server for SSR/ISR pages and sitemap generation.
 */
export async function getServerCampaigns(status = 'active'): Promise<Campaign[]> {
  if (!hasServerCredentials()) return [];
  try {
    let query = supabaseAdmin.from('campaigns').select('*');
    if (status && status !== 'all') {
      if (status === 'active') {
        query = query.or(
          'status.eq.active,status.eq.approved,status.eq.pending,status.is.null'
        );
      } else {
        query = query.eq('status', status);
      }
    }
    const { data, error } = await query.order('created_at', { ascending: false });
    if (error) {
      console.warn('getServerCampaigns error:', error.message);
      return [];
    }
    return sortCampaignsByLatest((data ?? []).map(mapCampaignRow));
  } catch (err) {
    console.warn('getServerCampaigns exception:', err);
    return [];
  }
}

/**
 * Fetch a single campaign or approved emergency campaign by ID on the server.
 */
export async function getServerCampaignById(id: string): Promise<Campaign | null> {
  if (!hasServerCredentials() || !id) return null;
  try {
    if (id.startsWith('emergency_')) {
      const cleanId = id.replace('emergency_', '');
      const { data, error } = await supabaseAdmin
        .from('emergency_aid_requests')
        .select('*')
        .eq('id', cleanId)
        .maybeSingle();
      if (error || !data) return null;
      return mapEmergencyCampaignRow(data);
    }

    const { data, error } = await supabaseAdmin
      .from('campaigns')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    if (error || !data) return null;
    return mapCampaignRow(data);
  } catch (err) {
    console.warn('getServerCampaignById exception:', err);
    return null;
  }
}

/**
 * Attach public donor avatars/names onto raw donation rows.
 */
async function hydrateDonationDonors(
  rows: Record<string, unknown>[]
): Promise<{ donations: Donation[]; userAvatars: Record<string, string> }> {
  const userAvatars: Record<string, string> = {};
  if (rows.length === 0) {
    return { donations: [], userAvatars };
  }

  const userIds = Array.from(
    new Set(
      rows
        .map((r) => r.donor_id as string | undefined)
        .filter(
          (id): id is string =>
            Boolean(id) && id !== 'anonymous' && !id!.startsWith('anon_')
        )
    )
  );

  let hydratedRows = rows;
  if (userIds.length > 0) {
    try {
      const { data: usersData } = await supabaseAdmin
        .from('users')
        .select('id, avatar, name')
        .in('id', userIds);

      if (usersData && usersData.length > 0) {
        const userMap = new Map(usersData.map((u: any) => [u.id, u]));
        usersData.forEach((u: any) => {
          if (u.avatar && !String(u.avatar).startsWith('file://')) {
            if (u.id) userAvatars[u.id] = u.avatar;
            if (u.name) userAvatars[String(u.name).trim().toLowerCase()] = u.avatar;
          }
        });
        hydratedRows = rows.map((r: any) => {
          const u = userMap.get(r.donor_id);
          return {
            ...r,
            donor_avatar: r.donor_avatar || u?.avatar || null,
            donor_name: r.donor_name || u?.name || 'Generous Donor',
          };
        });
      }
    } catch (err) {
      console.warn('hydrateDonationDonors warning:', err);
    }
  }

  const mapped = sortDonationsByLatest(hydratedRows.map(mapDonationRow)).map(
    sanitizeDonationForPublic
  );
  return { donations: mapped, userAvatars };
}

/**
 * Fetch recent verified/public donations for the homepage feed.
 */
export async function getServerRecentDonations(limit = 5): Promise<Donation[]> {
  if (!hasServerCredentials()) return [];
  try {
    const { data, error } = await supabaseAdmin
      .from('donations')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit);
    if (error) {
      console.warn('getServerRecentDonations error:', error.message);
      return [];
    }
    const { donations } = await hydrateDonationDonors(
      (data ?? []) as Record<string, unknown>[]
    );
    return donations;
  } catch (err) {
    console.warn('getServerRecentDonations exception:', err);
    return [];
  }
}

/**
 * Fetch public donations and donor avatar map for a specific campaign.
 */
export async function getServerCampaignDonations(
  campaignId: string
): Promise<{ donations: Donation[]; userAvatars: Record<string, string> }> {
  if (!hasServerCredentials() || !campaignId) {
    return { donations: [], userAvatars: {} };
  }
  try {
    let query = supabaseAdmin
      .from('donations')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(50);

    if (campaignId === 'general') {
      query = query.or('campaign_id.is.null,campaign_id.eq.general');
    } else {
      query = query.eq('campaign_id', campaignId);
    }

    const { data, error } = await query;
    if (error) {
      console.warn('getServerCampaignDonations error:', error.message);
      return { donations: [], userAvatars: {} };
    }
    return hydrateDonationDonors((data ?? []) as Record<string, unknown>[]);
  } catch (err) {
    console.warn('getServerCampaignDonations exception:', err);
    return { donations: [], userAvatars: {} };
  }
}

/**
 * Fetch communities on the server for SSR/ISR pages.
 */
export async function getServerCommunities(): Promise<Community[]> {
  if (!hasServerCredentials()) return [];
  try {
    const { data, error } = await supabaseAdmin
      .from('communities')
      .select('*')
      .order('total_members', { ascending: false });
    if (error) {
      console.warn('getServerCommunities error:', error.message);
      return [];
    }
    return (data ?? []).map(mapCommunityRow);
  } catch (err) {
    console.warn('getServerCommunities exception:', err);
    return [];
  }
}

/**
 * Fetch approved testimonials on the server for SSR/ISR pages.
 */
export async function getServerTestimonials(): Promise<Testimonial[]> {
  if (!hasServerCredentials()) return [];
  try {
    const { data, error } = await supabaseAdmin
      .from('testimonials')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) {
      console.warn('getServerTestimonials error:', error.message);
      return [];
    }
    return (data ?? [])
      .map((row: Record<string, unknown>): Testimonial => ({
        id: row.id as string,
        name: (row.name as string) || '',
        role: (row.role as string) || '',
        city: (row.city as string) || '',
        quote: (row.quote as string) || '',
        avatar: (row.avatar as string) || '',
        createdBy: row.created_by as string | undefined,
        communityId: row.community_id as string | undefined,
        status: row.status as Testimonial['status'],
      }))
      .filter((item) => !item.status || item.status === 'approved');
  } catch (err) {
    console.warn('getServerTestimonials exception:', err);
    return [];
  }
}

/**
 * Fetch approved gallery photos on the server for SSR/ISR pages.
 */
export async function getServerGalleryPhotos(): Promise<GalleryPhoto[]> {
  if (!hasServerCredentials()) return [];
  try {
    const { data, error } = await supabaseAdmin
      .from('gallery_photos')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) {
      console.warn('getServerGalleryPhotos error:', error.message);
      return [];
    }
    return (data ?? [])
      .map((row: Record<string, unknown>): GalleryPhoto => ({
        id: row.id as string,
        title: (row.title as string) || '',
        city: (row.city as string) || '',
        image: (row.image as string) || '',
        category: (row.category as string) || '',
        createdBy: row.created_by as string | undefined,
        communityId: row.community_id as string | undefined,
        status: row.status as GalleryPhoto['status'],
      }))
      .filter((photo) => !photo.status || photo.status === 'approved');
  } catch (err) {
    console.warn('getServerGalleryPhotos exception:', err);
    return [];
  }
}

/**
 * Fetch community stories on the server.
 */
export async function getServerCommunityStories(): Promise<CommunityStory[]> {
  if (!hasServerCredentials()) return [];
  try {
    const { data, error } = await supabaseAdmin
      .from('community_stories')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) {
      console.warn('getServerCommunityStories error:', error.message);
      return [];
    }
    return (data ?? []).map((row: Record<string, unknown>): CommunityStory => ({
      id: row.id as string,
      title: (row.title as string) || '',
      category: row.category as CommunityStory['category'],
      location: (row.location as string) || '',
      date: (row.date as string) || '',
      image: (row.image as string) || '',
      summary: (row.summary as string) || '',
      impactMetric: (row.impact_metric as string) || '',
    }));
  } catch (err) {
    console.warn('getServerCommunityStories exception:', err);
    return [];
  }
}

/**
 * Fetch organization donation account / QR details on the server.
 */
export async function getServerAccountDetails(): Promise<AccountDetails[]> {
  if (!hasServerCredentials()) return [];
  try {
    const { data, error } = await supabaseAdmin
      .from('account_details')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) {
      console.warn('getServerAccountDetails error:', error.message);
      return [];
    }
    return (data ?? []) as AccountDetails[];
  } catch (err) {
    console.warn('getServerAccountDetails exception:', err);
    return [];
  }
}

/**
 * Fetch total member count without exposing user rows or PII.
 */
export async function getServerTotalMembersCount(): Promise<number> {
  if (!hasServerCredentials()) return 0;
  try {
    const { count, error } = await supabaseAdmin
      .from('users')
      .select('id', { count: 'exact', head: true });
    if (error) {
      console.warn('getServerTotalMembersCount error:', error.message);
      return 0;
    }
    return count ?? 0;
  } catch (err) {
    console.warn('getServerTotalMembersCount exception:', err);
    return 0;
  }
}

/**
 * Fetch public-safe member directory fields (omitting passwords, KYC documents, and private addresses).
 */
export async function getServerPublicMembers(): Promise<PublicMemberRecord[]> {
  if (!hasServerCredentials()) return [];
  try {
    const { data, error } = await supabaseAdmin
      .from('users')
      .select(
        'id, name, email, role, district_role, district, city, community_id, community_name, membership_id, status, is_verified, join_date, created_at, avatar'
      )
      .order('created_at', { ascending: false });

    if (error) {
      console.warn('getServerPublicMembers error:', error.message);
      return [];
    }

    return (data ?? []).map((row: any): PublicMemberRecord => ({
      id: row.id,
      name: String(row.name || '').replace(/\s*\([^)]*\)/g, '').trim(),
      email: row.email || undefined,
      role: row.role || 'member',
      districtRole: row.district_role || undefined,
      district_role: row.district_role || undefined,
      district: row.district || undefined,
      city: row.city || undefined,
      communityId: row.community_id || undefined,
      community_id: row.community_id || undefined,
      communityName: row.community_name || undefined,
      community_name: row.community_name || undefined,
      membershipId: row.membership_id || undefined,
      membership_id: row.membership_id || undefined,
      status: row.status || undefined,
      isVerified: Boolean(row.is_verified || row.status === 'approved'),
      is_verified: Boolean(row.is_verified || row.status === 'approved'),
      joinDate: row.join_date || undefined,
      join_date: row.join_date || undefined,
      created_at: row.created_at || undefined,
      avatar:
        row.avatar && !String(row.avatar).startsWith('file://')
          ? row.avatar
          : undefined,
    }));
  } catch (err) {
    console.warn('getServerPublicMembers exception:', err);
    return [];
  }
}

/**
 * Fetch active Super Admin & Executive Admin showcase videos on the server for SSR/ISR.
 */
export async function getServerVideos(): Promise<VideoUpload[]> {
  try {
    const result = await fetchVideoRowsFromSupabase();
    return filterHomeVideos((result.rows ?? []).map(mapVideoRow));
  } catch (err) {
    console.warn('getServerVideos exception:', err);
    return [];
  }
}

/**
 * Fetch all initial homepage datasets concurrently for SSR/ISR.
 */
export async function getHomeInitialData(): Promise<HomeInitialData> {
  const [
    campaigns,
    testimonials,
    stories,
    recentDonations,
    communities,
    totalMembersCount,
    accountDetails,
    videos,
  ] = await Promise.all([
    getServerCampaigns('active'),
    getServerTestimonials(),
    getServerCommunityStories(),
    getServerRecentDonations(5),
    getServerCommunities(),
    getServerTotalMembersCount(),
    getServerAccountDetails(),
    getServerVideos(),
  ]);

  return {
    campaigns,
    testimonials,
    stories,
    recentDonations,
    communities,
    totalMembersCount,
    accountDetails,
    videos,
  };
}

