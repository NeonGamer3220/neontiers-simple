import { Card, Head, Rows, Shell, Tiles, Toolbar } from '../Skeletons';

export default function Loading() {
  return (
    <Shell>
      <Head lead={false} />
      <Toolbar n={2} />
      <Card h={300} title={false} />
    </Shell>
  );
}
