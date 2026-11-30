import type { Metadata, Viewport } from 'next';
import Script from 'next/script';
import './globals.css';
import { LanguageProvider } from '../context/LanguageContext';
import { GA_MEASUREMENT_ID } from '../lib/gtag';
import GoogleAnalyticsPageView from '../components/GoogleAnalyticsPageView';

const BASE_URL = 'https://www.mfcttrust.com';

// ─── Global Site Metadata ───────────────────────────────────────────────────
export const metadata: Metadata = {
  metadataBase: new URL(BASE_URL),

  title: {
    default: 'Mohammad Faeem Charitable Trust (MFCT) — याद उनकी, सेवा हमारी',
    template: '%s | MFCT — Mohammad Faeem Charitable Trust',
  },

  description:
    'MFCT (Mohammad Faeem Charitable Trust) एक पारदर्शी, ज़मीनी स्तर का कल्याणकारी नेटवर्क है। चिकित्सा सहायता, निकाह शगुन, जनाज़ा सेवाएं और शिक्षा सहायता — सीधे परिवारों तक, बिना किसी बिचौलिए के।',

  keywords: [
    'MFCT', 'Mohammad Faeem Charitable Trust', 'Muslim NGO India',
    'Islamic charity UP', 'zakat', 'sadaqah', 'NGO Bareilly', 'NGO Uttar Pradesh',
    'جنازہ', 'janazah service', 'nikah support', 'medical aid NGO',
    'community welfare', 'grassroots charity India', 'transparent NGO',
    'मोहम्मद फ़ईम चैरिटेबल ट्रस्ट', 'एनजीओ उत्तर प्रदेश', 'ज़कात', 'निकाह सहायता',
  ],

  authors: [{ name: 'MFCT Team', url: BASE_URL }],
  creator: 'Mohammad Faeem Charitable Trust',
  publisher: 'Mohammad Faeem Charitable Trust',

  // Robots
  robots: {
    index: true,
    follow: true,
    nocache: false,
    googleBot: {
      index: true,
      follow: true,
      noimageindex: false,
      'max-video-preview': -1,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },

  // Canonical
  alternates: {
    canonical: '/',
    languages: {
      'hi-IN': '/hi',
      'ur-PK': '/ur',
      'en-IN': '/',
    },
  },

  // Open Graph — Facebook / WhatsApp / LinkedIn
  openGraph: {
    type: 'website',
    locale: 'hi_IN',
    alternateLocale: ['en_IN', 'ur_PK'],
    url: '/',
    siteName: 'Mohammad Faeem Charitable Trust',
    title: 'MFCT — याद उनकी, सेवा हमारी | Mohammad Faeem Charitable Trust',
    description:
      'चिकित्सा सहायता, निकाह शगुन, जनाज़ा सेवाएं और शिक्षा — 100% पारदर्शी सामुदायिक एस्क्रो द्वारा संचालित। MFCT के साथ जुड़ें।',
    images: [
      {
        url: `${BASE_URL}/og-image.jpg`,
        width: 1200,
        height: 630,
        alt: 'Mohammad Faeem Charitable Trust — Yaad Unki, Seva Hamari',
        type: 'image/jpeg',
      },
    ],
  },

  // Twitter / X Cards
  twitter: {
    card: 'summary_large_image',
    site: '@mfcttrust',
    creator: '@mfcttrust',
    title: 'MFCT — याद उनकी, सेवा हमारी | Mohammad Faeem Charitable Trust',
    description:
      'पारदर्शी सामुदायिक सहायता — चिकित्सा, निकाह, जनाज़ा और शिक्षा सेवाएं। 100% डायरेक्ट, 0% बिचौलिया।',
    images: [`${BASE_URL}/og-image.jpg`],
  },

  // App Icons & Manifest
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: 'any' },
      { url: '/icon.png', type: 'image/png' },
      { url: '/logo.svg', type: 'image/svg+xml' },
    ],
    shortcut: '/favicon.ico',
    apple: '/apple-icon.png',
  },

  // Verification — add actual codes from Google Search Console, Bing, etc.
  // verification: {
  //   google: 'YOUR_GOOGLE_SITE_VERIFICATION_TOKEN',
  //   yandex: 'YOUR_YANDEX_TOKEN',
  //   bing: 'YOUR_BING_TOKEN',
  // },

  category: 'charity',

  other: {
    'google-adsense-account': 'ca-pub-9950098479644890',
  },
};

// ─── Viewport / Theme Color ──────────────────────────────────────────────────
export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f9f5ec' },
    { media: '(prefers-color-scheme: dark)', color: '#1a3c2c' },
  ],
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
};

// ─── JSON-LD Organisation Schema ─────────────────────────────────────────────
const organizationSchema = {
  '@context': 'https://schema.org',
  '@type': 'NGO',
  name: 'Mohammad Faeem Charitable Trust',
  alternateName: ['MFCT', 'मोहम्मद फ़ईम चैरिटेबल ट्रस्ट'],
  url: BASE_URL,
  logo: `${BASE_URL}/mfct-logo.png`,
  image: `${BASE_URL}/og-image.jpg`,
  description:
    'A transparent, grassroots welfare network providing medical aid, Nikah support, education, and Janazah services to poor families across Uttar Pradesh, India.',
  foundingDate: '2021',
  areaServed: {
    '@type': 'State',
    name: 'Uttar Pradesh',
    containedInPlace: { '@type': 'Country', name: 'India' },
  },
  contactPoint: {
    '@type': 'ContactPoint',
    telephone: '+91-82180-17226',
    email: 'info@mfcttrust.com',
    contactType: 'customer support',
    availableLanguage: ['Hindi', 'Urdu', 'English'],
  },
  sameAs: [
    'https://www.facebook.com/mfcttrust',
    'https://www.instagram.com/mfcttrust',
  ],
  nonprofitStatus: 'Section8Company',
};

const ADSENSE_CLIENT_ID = process.env.NEXT_PUBLIC_ADSENSE_CLIENT_ID || 'ca-pub-9950098479644890';

// ─── RootLayout ──────────────────────────────────────────────────────────────
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="hi" dir="ltr" suppressHydrationWarning>
      <head>
        {/* Preconnect to Google Fonts CDN */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {/* Google AdSense Script - between <head></head> for AdSense crawler verification */}
        {ADSENSE_CLIENT_ID && (
          <script
            async
            src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE_CLIENT_ID}`}
            crossOrigin="anonymous"
          />
        )}
      </head>
      <body suppressHydrationWarning>
        {/* JSON-LD Structured Data - safe in body to avoid third-party script collision */}
        <script
          type="application/ld+json"
          id="organization-schema"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationSchema) }}
        />
        {/* Google Analytics (gtag.js) */}
        {GA_MEASUREMENT_ID && (
          <>
            <Script
              strategy="afterInteractive"
              src={`https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`}
            />
            <Script
              id="google-analytics"
              strategy="afterInteractive"
              dangerouslySetInnerHTML={{
                __html: `
                  window.dataLayer = window.dataLayer || [];
                  function gtag(){dataLayer.push(arguments);}
                  gtag('js', new Date());
                  gtag('config', '${GA_MEASUREMENT_ID}', {
                    send_page_view: false,
                  });
                `,
              }}
            />
          </>
        )}
        {process.env.NEXT_PUBLIC_ENV === 'development' && (
          <div style={{
            position: 'fixed',
            bottom: 0,
            left: 0,
            right: 0,
            background: 'linear-gradient(90deg, #f59e0b, #ef4444)',
            color: '#000',
            textAlign: 'center',
            fontSize: '12px',
            fontWeight: 700,
            padding: '4px 0',
            zIndex: 99999,
            letterSpacing: '0.05em',
            fontFamily: 'monospace',
          }}>
            ⚠️ DEV ENVIRONMENT — Using <code style={{ background: 'rgba(0,0,0,0.15)', padding: '0 4px', borderRadius: '3px' }}>dev</code> schema — Dummy Data Only — Changes won&apos;t affect production
          </div>
        )}
        <LanguageProvider>
          <GoogleAnalyticsPageView />
          {children}
        </LanguageProvider>
      </body>
    </html>
  );
}
