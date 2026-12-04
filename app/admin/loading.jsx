import { Card, Head, Shell, Tiles } from './Skeletons';

export default function Loading() {
  return (
    <Shell>
      <Head lead={false} />
      <Tiles n={6} />
      <div className="adm-two">
        <Card h={240} />
        <Card h={240} />
      </div>
      <Card h={180} />
      <Card h={320} />
    </Shell>
  );
}
