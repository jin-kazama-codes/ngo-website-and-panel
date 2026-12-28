'use client';

import { AppStateProvider, useAppState } from '../providers/AppStateProvider';
import { HomePage } from '../page-components/HomePage';
import { MonthlyPaymentReminder } from '../components/MonthlyPaymentReminder';
import { useRouter } from 'next/navigation';
import type { HomeInitialData } from '../lib/serverData';

function HomeContent({ initialData }: { initialData?: HomeInitialData }) {
  const router = useRouter();
  const {
    handleOpenDonate,
    handleOpenRegister,
    handleOpenZakatCalc,
    isAuthenticated,
    activeUser,
  } = useAppState();

  return (
    <>
      {isAuthenticated && activeUser && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4">
          <MonthlyPaymentReminder user={activeUser} showPopupOnMount={false} />
        </div>
      )}
      <HomePage
      initialData={initialData}
      onDonate={(c) => handleOpenDonate(c)}
      onOpenRegister={handleOpenRegister}
      showRegistrationCta={!isAuthenticated}
      onNavigatePage={(page: string) => {
        const routes: Record<string, string> = {
          home: '/',
          campaigns: '/campaigns',
          communities: '/communities',
          about: '/about',
          gallery: '/gallery',
          testimonials: '/testimonials',
          contact: '/contact',
        };
        router.push(routes[page] ?? '/');
        window.scrollTo(0, 0);
      }}
      onOpenZakatCalc={handleOpenZakatCalc}
    />
    </>
  );
}

export default function HomeClient({ initialData }: { initialData?: HomeInitialData }) {
  return (
    <AppStateProvider isPublicLayout currentPage="home">
      <HomeContent initialData={initialData} />
    </AppStateProvider>
  );
}
