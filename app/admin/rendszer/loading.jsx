import { Card, Head, Rows, Shell, Tiles, Toolbar } from '../Skeletons';

export default function Loading() {
  return (
    <Shell>
      <Head />
      <Tiles n={4} />
      <Card h={200} />
      <Card h={200} />
    </Shell>
  );
}
