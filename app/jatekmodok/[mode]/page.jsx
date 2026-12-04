import { notFound, redirect } from 'next/navigation';
import { gmBySlug } from '../../../lib/tiers';

// A játékmódok már a főoldalon, egy oldalon vannak (/#vanilla). A régi linkek ide irányítanak át.
export default async function ModeRedirect({ params }) {
  const gm = gmBySlug((await params).mode);
  if (!gm) notFound();
  redirect(`/#${gm.slug}`);
}
