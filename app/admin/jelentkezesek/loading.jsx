import { Card, Head, Rows, Shell, Tiles, Toolbar } from '../Skeletons';

export default function Loading() {
  return (
    <Shell>
      <Head lead={false} />
      <Toolbar n={3} />
      <Rows n={8} h={60} />
    </Shell>
  );
}
