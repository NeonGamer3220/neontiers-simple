import NotFoundView from '../../components/NotFoundView';

export const metadata = { title: '404 – NeonTiers', robots: { index: false, follow: false } };

export default function Page() {
  return <NotFoundView />;
}
