'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';

interface AdSenseBannerProps {
  slot?: string;
  format?: 'auto' | 'fluid' | 'rectangle' | 'horizontal' | 'vertical';
  responsive?: boolean;
  className?: string;
  style?: React.CSSProperties;
}

/**
 * Reusable Google AdSense Banner Component.
 * Safely initializes ad slots once per mount/route change and skips empty or dev slots.
 */
export default function AdSenseBanner({
  slot,
  format = 'auto',
  responsive = true,
  className = '',
  style = { display: 'block' },
}: AdSenseBannerProps) {
  const pathname = usePathname();
  const insRef = useRef<HTMLModElement | null>(null);
  const clientId =
    process.env.NEXT_PUBLIC_ADSENSE_CLIENT_ID || 'ca-pub-9950098479644890';
  const isDevEnv = process.env.NEXT_PUBLIC_ENV === 'development';

  useEffect(() => {
    if (!slot || !clientId || isDevEnv) return;
    const insEl = insRef.current;
    if (!insEl || insEl.getAttribute('data-adsbygoogle-status')) return;

    try {
      ((window as any).adsbygoogle = (window as any).adsbygoogle || []).push({});
    } catch (err) {
      console.error('AdSense banner error:', err);
    }
  }, [slot, clientId, isDevEnv, pathname]);

  if (!slot || !clientId || isDevEnv) {
    return null;
  }

  return (
    <div
      key={`${pathname}-${slot}`}
      className={`adsense-container overflow-hidden my-4 text-center ${className}`}
    >
      <ins
        ref={insRef}
        className="adsbygoogle"
        style={style}
        data-ad-client={clientId}
        data-ad-slot={slot}
        data-ad-format={format}
        data-full-width-responsive={responsive ? 'true' : 'false'}
      />
    </div>
  );
}
