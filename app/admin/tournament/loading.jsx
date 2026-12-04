import { Card, Head, Rows, Shell, Tiles, Toolbar } from '../Skeletons';

export default function Loading() {
  return (
    <Shell>
      <Head lead={false} />
      <Toolbar n={2} />
      <Rows n={5} h={90} />
    </Shell>
  );
}
