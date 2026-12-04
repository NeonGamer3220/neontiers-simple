import { Head, Rows, Shell, Tiles, Toolbar } from '../Skeletons';

export default function Loading() {
  return (
    <Shell>
      <Head lead />
      <Tiles n={5} />
      <Toolbar n={4} />
      <Rows n={6} h={96} gap={10} />
    </Shell>
  );
}
