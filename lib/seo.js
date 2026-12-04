export const siteUrl = () => {
  const u = process.env.SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : 'http://localhost:3000');
  return new URL(u.startsWith('http') ? u : `https://${u}`);
};

export const SITE_NAME = 'NeonTiers';
export const SITE_DESC = 'NeonTiers – magyar Minecraft PvP tierlista játékmódonként.';
const BANNER = { url: '/og.png', width: 1200, height: 630, alt: 'NeonTiers – magyar Minecraft PvP tierlista' };

export function pageMeta({ title, description = SITE_DESC, image = null, path }) {
  const img = image ? { url: image, width: 256, height: 256, alt: title } : BANNER;
  return {
    title,
    description,
    ...(path ? { alternates: { canonical: path } } : {}),
    openGraph: { title, description, siteName: SITE_NAME, locale: 'hu_HU', type: 'website', ...(path ? { url: path } : {}), images: [img] },
    twitter: { card: image ? 'summary' : 'summary_large_image', title, description, images: [img.url] },
  };
}
