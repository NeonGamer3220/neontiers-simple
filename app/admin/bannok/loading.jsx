import { Head, Rows, Shell, Tiles } from '../Skeletons';

export default function Loading() {
  return (
    <Shell>
      <Head />
      <Tiles n={3} />
      <Rows n={6} h={64} />
    </Shell>
  );
}
