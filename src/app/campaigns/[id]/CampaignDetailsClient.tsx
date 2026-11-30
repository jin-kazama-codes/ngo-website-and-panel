'use client';

import { AppStateProvider } from '../../../providers/AppStateProvider';
import { CampaignDetailsPage } from '../../../page-components/CampaignDetailsPage';
import type { Campaign, Donation } from '../../../types';

interface CampaignDetailsClientProps {
  initialCampaign: Campaign | null;
  initialDonations: Donation[];
  initialUserAvatars: Record<string, string>;
}

export default function CampaignDetailsClient({
  initialCampaign,
  initialDonations,
  initialUserAvatars,
}: CampaignDetailsClientProps) {
  return (
    <AppStateProvider isPublicLayout currentPage="campaigns">
      <CampaignDetailsPage
        initialCampaign={initialCampaign}
        initialDonations={initialDonations}
        initialUserAvatars={initialUserAvatars}
        hasInitialData
      />
    </AppStateProvider>
  );
}

