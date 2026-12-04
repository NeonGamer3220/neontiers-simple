import { adminDb, getStaffSession } from '../../../lib/admin';
import { docVars, fillDoc, groupedDocs } from '../../../lib/docs';
import { loadDocOverrides } from '../../../lib/docsStore';
import { loadPointSettings } from '../../../lib/settings';
import DocsBrowser from './DocsBrowser';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Dokumentumok | NeonTiers admin' };

const fmt = (iso) => new Date(iso).toLocaleString('hu-HU', { timeZone: 'Europe/Budapest', dateStyle: 'medium', timeStyle: 'short' });

export default async function DocsPage() {
  const session = await getStaffSession();
  if (!session) return null;
  const db = adminDb();
  const [{ map: overrides }, points] = await Promise.all([
    loadDocOverrides(db),
    loadPointSettings(db).catch(() => null),
  ]);
  const vars = docVars(points);
  const groups = groupedDocs(session.role).map((g) => ({
    key: g.key, title: g.title, hint: g.hint,
    docs: g.docs.map((d) => {
      const ov = overrides.get(d.slug);
      return { slug: d.slug, title: d.title, summary: d.summary, text: fillDoc(ov?.body ?? d.body, vars), edited: ov ? `${ov.updated_by || 'ismeretlen'}, ${fmt(ov.updated_at)}` : null };
    }),
  }));
  return <DocsBrowser groups={groups} />;
}
