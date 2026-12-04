import './globals.css';
import ChunkReload from '../components/ChunkReload';
import { SITE_NAME, pageMeta, siteUrl } from '../lib/seo';

export const metadata = {
  metadataBase: siteUrl(),
  applicationName: SITE_NAME,
  icons: { icon: '/logo.png', apple: '/logo.png' },
  ...pageMeta({ title: 'NeonTiers | Ranglista' }),
};
export const viewport = { width: 'device-width', initialScale: 1, themeColor: '#8f7cff', colorScheme: 'dark' };

export default function RootLayout({ children }) {
  return (
    <html lang="hu">
      <head>
        <link rel="preload" href="/logo.png" as="image" type="image/png" />
        <link rel="preload" href="/fonts/montserrat-latin-wght-normal.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
      </head>
      <body><ChunkReload />{children}</body>
    </html>
  );
}
