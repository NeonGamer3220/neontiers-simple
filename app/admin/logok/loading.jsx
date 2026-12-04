import { Card, Head, Rows, Shell, Tiles, Toolbar } from '../Skeletons';

export default function Loading() {
  return (
    <Shell>
      <Head lead={false} />
      <Toolbar n={4} />
      <Rows n={12} h={38} gap={6} />
    </Shell>
  );
}
