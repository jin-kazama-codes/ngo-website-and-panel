'use client';

import { AppStateProvider, useAppState } from '../../providers/AppStateProvider';
import { CommunitiesPage } from '../../page-components/CommunitiesPage';
import type { Community } from '../../types';

function CommunitiesContent({ initialCommunities }: { initialCommunities?: Community[] }) {
  const { handleOpenRegister, isAuthenticated } = useAppState();
  return (
    <CommunitiesPage
      initialCommunities={initialCommunities}
      onOpenRegister={isAuthenticated ? undefined : handleOpenRegister}
    />
  );
}

export default function CommunitiesClient({ initialCommunities }: { initialCommunities?: Community[] }) {
  return (
    <AppStateProvider isPublicLayout currentPage="communities">
      <CommunitiesContent initialCommunities={initialCommunities} />
    </AppStateProvider>
  );
}
