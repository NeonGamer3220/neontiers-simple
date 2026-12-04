import { Card, Head, Rows, Shell, Tiles, Toolbar } from '../Skeletons';

export default function Loading() {
  return (
    <Shell>
      <Head />
      <Rows n={6} h={72} />
    </Shell>
  );
}
