import { Head, Rows, Shell } from '../Skeletons';

export default function Loading() {
  return (
    <Shell>
      <Head />
      <Rows n={6} h={64} />
    </Shell>
  );
}
