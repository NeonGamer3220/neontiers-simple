'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import GmIcon from './GmIcon';
import { setMode, useMode } from '../lib/modeTab';
import { GAMEMODES } from '../lib/tiers';

export default function Tabs() {
  const path = usePathname();
  const mode = useMode();
  const home = path === '/';
  const items = [{ slug: 'overall', label: 'Összes', href: '/' }].concat(
    GAMEMODES.map((g) => ({ ...g, href: `/#${g.slug}` })));
  return (
    <div className="tabsWrap">
      <div className="tabsScroller">
        <div className="tabRow">
          {items.map((t) => {
            const on = home && (t.slug === 'overall' ? !mode : mode === t.slug);
            return (
              <Link key={t.slug} href={t.href} scroll={false} className={'tabBtn' + (on ? ' active' : '')} aria-current={on ? 'page' : undefined}
                onClick={home ? (e) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return; e.preventDefault(); setMode(t.slug === 'overall' ? '' : t.slug); } : undefined}>
                <span className="tabIcon"><GmIcon slug={t.slug} label={t.label} size={26} /></span>
                <span className="tabLabel">{t.label}</span>
                {on && <span className="tabActiveLine" />}
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
