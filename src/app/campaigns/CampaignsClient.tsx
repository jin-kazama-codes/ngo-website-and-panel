'use client';

import { AppStateProvider, useAppState } from '../../providers/AppStateProvider';
import { CampaignsPage } from '../../page-components/CampaignsPage';
import type { Campaign } from '../../types';

function CampaignsContent({ initialCampaigns }: { initialCampaigns?: Campaign[] }) {
  const { handleOpenDonate } = useAppState();
  return <CampaignsPage onDonate={(c) => handleOpenDonate(c)} initialCampaigns={initialCampaigns} />;
}

export default function CampaignsClient({ initialCampaigns }: { initialCampaigns?: Campaign[] }) {
  return (
    <AppStateProvider isPublicLayout currentPage="campaigns">
      <CampaignsContent initialCampaigns={initialCampaigns} />
    </AppStateProvider>
  );
}
