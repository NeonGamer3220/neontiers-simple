'use client';
import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import NotFoundView from '../components/NotFoundView';

// Nem létező oldal -> a böngésző a /404 címre kerül (ugyanaz a nézet, ezért nincs villanás).
export default function NotFound() {
  const router = useRouter();
  const path = usePathname();
  useEffect(() => {
    if (path !== '/404') router.replace('/404');
  }, [path, router]);
  return <NotFoundView />;
}
