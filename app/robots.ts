import type { MetadataRoute } from 'next';
import { getSiteUrl } from '@/lib/shared/site-url';

export default function robots(): MetadataRoute.Robots {
  const baseUrl = getSiteUrl();

  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: ['/api/', '/preview', '/admin/', '/account', '/membership', '/chart?', '/bazi?'],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
    host: baseUrl,
  };
}
