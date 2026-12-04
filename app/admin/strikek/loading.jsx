import { Card, Head, Rows, Shell, Tiles, Toolbar } from '../Skeletons';

export default function Loading() {
  return (
    <Shell>
      <Head />
      <Tiles n={3} />
      <Card h={280} />
    </Shell>
  );
}
