import { headUrl } from '../lib/head';

export default function Head({ id, size = 64, type = 'avatar', className, width, height, loading, fetchPriority, style }) {
  return (
    <img
      className={className}
      src={headUrl(id, size, type)}
      alt=""
      width={width}
      height={height}
      loading={loading}
      fetchPriority={fetchPriority}
      decoding="async"
      referrerPolicy="no-referrer"
      style={style}
    />
  );
}
