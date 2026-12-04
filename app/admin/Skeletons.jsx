// Oldalankénti betöltőképernyők építőkockái: mindegyik oldal a saját elrendezéséhez hasonló vázat mutat.
const Bar = ({ w, h = 16, mb = 0, style }) => <div className="adm-skel" style={{ width: w, maxWidth: '100%', height: h, marginBottom: mb, ...style }} />;

export const Head = ({ lead = true }) => (
  <div style={{ marginBottom: 20 }}>
    <Bar w={240} h={30} mb={12} />
    {lead && <Bar w={420} h={14} />}
  </div>
);

export const Tiles = ({ n = 6 }) => (
  <div className="adm-tiles" style={{ marginBottom: 16 }}>
    {Array.from({ length: n }, (_, i) => <div key={i} className="adm-skel" style={{ height: 78 }} />)}
  </div>
);

export const Card = ({ h = 220, title = true }) => (
  <section className="adm-card" style={{ marginBottom: 16 }}>
    {title && <Bar w={200} h={20} mb={16} />}
    <div className="adm-skel" style={{ height: h }} />
  </section>
);

export const Rows = ({ n = 8, h = 44, gap = 8 }) => (
  <div style={{ display: 'grid', gap }}>
    {Array.from({ length: n }, (_, i) => <div key={i} className="adm-skel" style={{ height: h }} />)}
  </div>
);

export const Toolbar = ({ n = 3 }) => (
  <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 16 }}>
    {Array.from({ length: n }, (_, i) => <Bar key={i} w={i === 0 ? 260 : 120} h={38} />)}
  </div>
);

export const Shell = ({ children }) => <div aria-busy="true" aria-live="polite">{children}</div>;
