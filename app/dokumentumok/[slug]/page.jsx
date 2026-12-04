import Link from 'next/link';
import { notFound } from 'next/navigation';
import SiteShell from '../../../components/SiteShell';
import DocIcon, { splitTitle } from '../../../components/DocIcons';
import { renderMarkdown } from '../../../components/markdownLite';
import { LEGAL, PUBLIC_DOCS, publicDocBySlug } from '../../../lib/publicDocs';
import { pageMeta } from '../../../lib/seo';

export const dynamicParams = false;
export const generateStaticParams = () => PUBLIC_DOCS.map((d) => ({ slug: d.slug }));

export async function generateMetadata({ params }) {
  const d = publicDocBySlug((await params).slug);
  return d ? pageMeta({ title: `${d.title} | NeonTiers`, description: d.description, path: `/dokumentumok/${d.slug}` }) : {};
}

const plainTitle = (t) => String(t || '').replace(/^[^\p{L}\p{N}]+\s*/u, '');

export default async function DocumentPage({ params }) {
  const d = publicDocBySlug((await params).slug);
  if (!d) notFound();
  const sections = d.sections.map((s) => ({ ...s, ...splitTitle(s.title) }));
  return (
    <SiteShell tabs={false}>
      <div className="docPage">
        <Link href="/dokumentumok" className="docBack">← Dokumentumok</Link>
        <h1 className="docTitle">{plainTitle(d.title)}</h1>
        {d.dated && <p className="docUpdated">Utolsó frissítés: {LEGAL.updated}</p>}
        <div className="docLayout">
          <aside className="docToc">
            <nav className="docTocCard" aria-label="Tartalomjegyzék">
              <div className="docTocHead">Tartalom</div>
              <ol>
                {sections.map((s, i) => (
                  <li key={i}>
                    <a href={`#szakasz-${i + 1}`}>
                      <span className="docTocIco"><DocIcon emoji={s.emoji} size={15} /></span>
                      <span className="docTocNum">{i + 1}</span>
                      <span className="docTocTxt">{s.text}</span>
                    </a>
                  </li>
                ))}
              </ol>
            </nav>
          </aside>
          <div className="docSections">
            {sections.map((s, i) => (
              <article className="docSec" id={`szakasz-${i + 1}`} key={i}>
                <header className="docSecHead">
                  <span className="docSecIco"><DocIcon emoji={s.emoji} size={20} /></span>
                  <div>
                    <span className="docSecIdx">{i + 1}. szakasz</span>
                    <h2>{s.text}</h2>
                  </div>
                </header>
                <div className="docSecBody">{renderMarkdown(s.body)}</div>
              </article>
            ))}
          </div>
        </div>
      </div>
    </SiteShell>
  );
}
