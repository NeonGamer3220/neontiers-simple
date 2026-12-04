const ORDER = ['vanilla', 'uhc', 'pot', 'nethpot', 'smp', 'sword', 'axe', 'mace', 'spearmace', 'cart', 'diasmp', 'ogvanilla', 'shieldlessuhc',
  'creeper', 'spearelytra', 'trident', 'stickfight', 'boxing', 'combo', 'bridge', 'nodebuff', 'op', 'soup', 'fireballfight', 'overall'];

export default function GmIcon({ slug, size = 22 }) {
  const i = ORDER.indexOf(String(slug).toLowerCase());
  if (i < 0) return <span className="gmIcon" style={{ width: size, height: size }} aria-hidden="true" />;
  return (
    <span
      className="gmIcon"
      aria-hidden="true"
      style={{ width: size, height: size, backgroundSize: `${ORDER.length * size}px ${size}px`, backgroundPosition: `${-i * size}px 0` }}
    />
  );
}
