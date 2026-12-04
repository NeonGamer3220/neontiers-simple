import { Card, Head, Rows, Shell, Tiles, Toolbar } from '../Skeletons';

export default function Loading() {
  return (
    <Shell>
      <Head lead={false} />
      <Toolbar n={4} />
      <Rows n={9} h={56} />
    </Shell>
  );
}
