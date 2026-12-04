const LONG = 'public, max-age=604800, stale-while-revalidate=2592000';

export default {
  reactStrictMode: true,
  poweredByHeader: false,
  compress: true,
  serverExternalPackages: ['sharp'],
  // a már megnyitott admin oldalak 30 mp-ig a böngészőben maradnak: oda-vissza lépkedés azonnali (mentés után a router.refresh() frissít)
  experimental: { staleTimes: { dynamic: 30, static: 180 } },
  async redirects() {
    return [
      { source: '/admin/biztonsag', destination: '/admin/fiok', permanent: true },
      { source: '/szabalyzat', destination: '/dokumentumok/tesztelesi-szabalyzat', permanent: true },
    ];
  },
  async headers() {
    return [
      { source: '/icons/:path*', headers: [{ key: 'Cache-Control', value: LONG }] },
      { source: '/fonts/:path*', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
      { source: '/logo.png', headers: [{ key: 'Cache-Control', value: LONG }] },
      { source: '/titles/:path*', headers: [{ key: 'Cache-Control', value: LONG }] },
      { source: '/og.png', headers: [{ key: 'Cache-Control', value: LONG }] },
      { source: '/favicon.ico', headers: [{ key: 'Cache-Control', value: LONG }] },
    ];
  },
};
