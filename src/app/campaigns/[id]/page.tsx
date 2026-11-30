import type { Metadata } from 'next';
import CampaignDetailsClient from './CampaignDetailsClient';
import {
  getServerCampaignById,
  getServerCampaignDonations,
} from '../../../lib/serverData';

export const revalidate = 60;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const campaign = await getServerCampaignById(id);

  if (!campaign) {
    return {
      title: 'Campaign Details — MFCT',
      description:
        'Verified welfare relief campaign by Mohammad Faeem Charitable Trust (MFCT).',
      robots: { index: false, follow: true },
    };
  }

  const cleanStory = (campaign.story || '').replace(/\s+/g, ' ').trim();
  const description =
    cleanStory.length > 0
      ? cleanStory.slice(0, 155) + (cleanStory.length > 155 ? '…' : '')
      : `Support ${campaign.title} in ${campaign.city || 'India'} — verified ${campaign.category} relief campaign by Mohammad Faeem Charitable Trust (MFCT).`;

  const ogImage = campaign.mainImage || '/og-image.jpg';

  return {
    title: campaign.title,
    description,
    alternates: { canonical: `/campaigns/${id}` },
    openGraph: {
      title: `${campaign.title} | MFCT Verified Relief Campaign`,
      description,
      url: `/campaigns/${id}`,
      type: 'article',
      images: [{ url: ogImage, alt: campaign.title }],
    },
    twitter: {
      card: 'summary_large_image',
      title: campaign.title,
      description,
      images: [ogImage],
    },
  };
}

export default async function CampaignDetails({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [campaign, donationResult] = await Promise.all([
    getServerCampaignById(id),
    getServerCampaignDonations(id),
  ]);

  return (
    <CampaignDetailsClient
      initialCampaign={campaign}
      initialDonations={donationResult.donations}
      initialUserAvatars={donationResult.userAvatars}
    />
  );
}
