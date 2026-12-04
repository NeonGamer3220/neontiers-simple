import { Rows, Shell } from '../Skeletons';

export default function Loading() {
  return (
    <Shell>
      <div className="adm-skel" style={{ height: 150, borderRadius: 22, marginBottom: 20 }} />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(300px,1fr))', gap: 14 }}>
        {Array.from({ length: 6 }, (_, i) => <div key={i} className="adm-skel" style={{ height: 150, borderRadius: 18 }} />)}
      </div>
    </Shell>
  );
}
