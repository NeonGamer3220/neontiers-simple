import SiteShell from '../../../components/SiteShell';
import { pageMeta } from '../../../lib/seo';
import { PM_INTRO, PM_TITLE } from '../../../lib/partnerForm';
import PartnerForm from './PartnerForm';

export const metadata = pageMeta({
  title: `${PM_TITLE} | NeonTiers`,
  description: 'Jelentkezz Partner Managernek a NeonTiersnél.',
  path: '/jelentkezes/partner-manager',
});

export default function PartnerManagerPage() {
  return (
    <SiteShell tabs={false}>
      <div className="pf">
        <header className="pfHero">
          <span className="pfBadge">Csatlakozz a staffhoz</span>
          <h1>{PM_TITLE}</h1>
          <p className="pfIntro">{PM_INTRO}</p>
        </header>
        <PartnerForm />
      </div>
    </SiteShell>
  );
}
