import { Card, Head, Rows, Shell, Tiles, Toolbar } from '../Skeletons';

export default function Loading() {
  return (
    <Shell>
      <div className="adm-skel" style={{ height: 130, marginBottom: 16 }} />
      <Tiles n={5} />
      <Card h={160} />
      <Card h={220} />
    </Shell>
  );
}
