import { NextResponse } from 'next/server';
import { getServerCampaigns } from '../../lib/serverData';

export const revalidate = 300;

const BASE_URL = 'https://www.mfcttrust.com';

const staticPages = [
  { url: '/', priority: '1.0', changeFrequency: 'weekly' },
  { url: '/about', priority: '0.9', changeFrequency: 'monthly' },
  { url: '/campaigns', priority: '0.9', changeFrequency: 'daily' },
  { url: '/communities', priority: '0.8', changeFrequency: 'weekly' },
  { url: '/members', priority: '0.8', changeFrequency: 'weekly' },
  { url: '/gallery', priority: '0.7', changeFrequency: 'weekly' },
  { url: '/testimonials', priority: '0.7', changeFrequency: 'monthly' },
  { url: '/niyamawali', priority: '0.7', changeFrequency: 'monthly' },
  { url: '/zakat-compliance', priority: '0.8', changeFrequency: 'monthly' },
  { url: '/contact', priority: '0.8', changeFrequency: 'monthly' },
  { url: '/privacy', priority: '0.4', changeFrequency: 'yearly' },
  { url: '/terms', priority: '0.4', changeFrequency: 'yearly' },
  { url: '/refund', priority: '0.4', changeFrequency: 'yearly' },
];

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export async function GET() {
  const now = new Date().toISOString();
  const activeCampaigns = await getServerCampaigns('active');

  const campaignEntries = activeCampaigns
    .filter((c) => Boolean(c.id))
    .map((c) => {
      const parsedDate = c.createdDate ? new Date(c.createdDate) : null;
      const lastmod =
        parsedDate && !isNaN(parsedDate.getTime())
          ? parsedDate.toISOString()
          : now;
      return {
        url: `/campaigns/${encodeURIComponent(c.id)}`,
        lastmod,
        priority: '0.8',
        changeFrequency: 'daily',
      };
    });

  const allEntries = [
    ...staticPages.map((p) => ({ ...p, lastmod: now })),
    ...campaignEntries,
  ];

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<?xml-stylesheet type="text/xsl" href="/sitemap.xsl"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${allEntries
  .map(
    (p) => `  <url>
    <loc>${escapeXml(`${BASE_URL}${p.url}`)}</loc>
    <lastmod>${p.lastmod}</lastmod>
    <changefreq>${p.changeFrequency}</changefreq>
    <priority>${p.priority}</priority>
  </url>`
  )
  .join('\n')}
</urlset>`;

  return new NextResponse(xml, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=300, s-maxage=300, stale-while-revalidate=3600',
    },
  });
}
