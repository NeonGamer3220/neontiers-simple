import { Card, Head, Rows, Shell, Tiles, Toolbar } from '../Skeletons';

export default function Loading() {
  return (
    <Shell>
      <Head />
      <Card h={180} />
      <Card h={140} />
      <Card h={260} />
    </Shell>
  );
}
