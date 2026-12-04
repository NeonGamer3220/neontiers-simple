import Link from 'next/link';
import SiteShell from '../../components/SiteShell';
import { PUBLIC_DOCS } from '../../lib/publicDocs';
import { pageMeta } from '../../lib/seo';

export const metadata = pageMeta({
  title: 'Dokumentumok | NeonTiers',
  description: 'A NeonTiers dokumentumai: Tesztelési Szabályzat, ÁSZF és Adatvédelmi tájékoztató.',
  path: '/dokumentumok',
});

export default function DocumentsPage() {
  return (
    <SiteShell tabs={false}>
      <div className="docPage">
        <h1 className="docTitle">Dokumentumok</h1>
        <div className="docGrid">
          {PUBLIC_DOCS.map((d) => (
            <Link key={d.slug} href={`/dokumentumok/${d.slug}`} className="docCard">
              <span className="docIcon" aria-hidden="true">{d.icon}</span>
              <h2>{d.title}</h2>
              <p>{d.summary}</p>
            </Link>
          ))}
        </div>
      </div>
    </SiteShell>
  );
}
