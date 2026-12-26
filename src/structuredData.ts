import { BUILD } from './buildInfo.ts';
import type { PublicPageLinks } from './publicPage.ts';

// The schema.org summary search engines and AI search read to describe the company and product
export function structuredData(publicUrl: string, links: PublicPageLinks): string {
  const organization = {
    '@type': 'Organization',
    '@id': `${publicUrl}/#organization`,
    name: 'DecaData',
    url: publicUrl,
    logo: `${publicUrl}/favicon.ico`,
    ...(links.contactEmail ? { email: links.contactEmail, contactPoint: { '@type': 'ContactPoint', contactType: 'customer support', email: links.contactEmail, url: `${publicUrl}/contact` } } : {}),
    ...(links.repoUrl ? { sameAs: [links.repoUrl] } : {}),
  };
  const product = {
    '@type': 'SoftwareApplication',
    name: 'FetchedBy',
    url: publicUrl,
    applicationCategory: 'BusinessApplication',
    operatingSystem: 'Web',
    description: 'Web analytics that shows which AI assistants, AI search engines and crawlers visit your site, next to your human visitors, including AI fetchers that never run JavaScript.',
    publisher: { '@id': `${publicUrl}/#organization` },
    softwareVersion: BUILD.version,
    ...(BUILD.updatedAt ? { dateModified: BUILD.updatedAt } : {}),
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD', description: `Free 14-day trial; ${links.repoUrl ? 'open source to self-host; ' : ''}hosted plans from $15 a month` },
  };
  const json = JSON.stringify({ '@context': 'https://schema.org', '@graph': [organization, product] }).replace(/</g, '\\u003c');
  return `<script type="application/ld+json">${json}</script>`;
}
