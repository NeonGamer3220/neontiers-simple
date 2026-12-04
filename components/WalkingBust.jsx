'use client';
import { useEffect, useState } from 'react';
import Bust from './Bust';
import { headKey } from '../lib/head';

const cache = new Map();

function analyse(url, modelHeader) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const k = img.naturalWidth / 64;
      const legacy = img.naturalHeight === 32 * k;
      if (!Number.isInteger(k) || k < 1 || (!legacy && img.naturalHeight !== 64 * k)) return reject(new Error('skin méret'));
      let slim = modelHeader === 'slim';
      let hatSolid = false;
      try {
        const c = document.createElement('canvas');
        c.width = img.naturalWidth; c.height = img.naturalHeight;
        const ctx = c.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(img, 0, 0);
        const clear = (x, y, w, h) => { const d = ctx.getImageData(x * k, y * k, w * k, h * k).data; for (let i = 3; i < d.length; i += 4) if (d[i] > 8) return false; return true; };
        const solid = (x, y, w, h) => { const d = ctx.getImageData(x * k, y * k, w * k, h * k).data; for (let i = 3; i < d.length; i += 4) if (d[i] < 255) return false; return true; };
        if (modelHeader !== 'slim' && modelHeader !== 'classic' && !legacy) slim = clear(51, 20, 1, 12);
        hatSolid = solid(40, 8, 8, 8);
      } catch {}
      resolve({ url, k, legacy, slim, hat: !legacy || !hatSolid });
    };
    img.onerror = () => reject(new Error('skin kép'));
    img.src = url;
  });
}

function loadSkin(id) {
  const key = headKey(id);
  if (!cache.has(key)) {
    const p = fetch(`/api/skin/${key}`)
      .then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.blob().then((b) => ({ b, model: r.headers.get('X-Skin-Model') })); })
      .then(({ b, model }) => analyse(URL.createObjectURL(b), model));
    p.catch(() => cache.delete(key));
    cache.set(key, p);
  }
  return cache.get(key);
}

function Box({ skin, S, dims: [w, h, d], uv: [u, v], grow = 0, mirror = false, left = 0, top = 0 }) {
  const { url, k, legacy } = skin;
  const texH = legacy ? 32 : 64;
  const g = grow;
  const W = (w + 2 * g) * S, H = (h + 2 * g) * S, D = (d + 2 * g) * S;
  const faces = [
    ['front', w, h, u + d, v + d, w, h, `translateZ(${D / 2}px)`],
    ['back', w, h, u + 2 * d + w, v + d, w, h, `rotateY(180deg) translateZ(${D / 2}px)`],
    ['right', d, h, mirror ? u + d + w : u, v + d, d, h, `rotateY(-90deg) translateZ(${W / 2}px)`],
    ['left', d, h, mirror ? u : u + d + w, v + d, d, h, `rotateY(90deg) translateZ(${W / 2}px)`],
    ['top', w, d, u + d, v, w, d, `rotateX(90deg) translateZ(${H / 2}px)`],
  ].map(([name, fw, fh, fu, fv, uw, uh, tr]) => {
    const dw = name === 'right' || name === 'left' ? D : W;
    const dh = name === 'top' ? D : H;
    const sx = dw / uw, sy = dh / uh;
    return (
      <i key={name} className="wb-face" style={{
        width: dw, height: dh, left: (W - dw) / 2, top: (H - dh) / 2,
        transform: `${tr}${mirror ? ' scaleX(-1)' : ''}`,
        backgroundImage: `url(${url})`,
        backgroundSize: `${64 * sx}px ${texH * sy}px`,
        backgroundPosition: `${-fu * sx}px ${-fv * sy}px`,
      }} />
    );
  });
  return <span className="wb-box" style={{ left: left - g * S, top: top - g * S, width: W, height: H }}>{faces}</span>;
}

function Model({ skin, S }) {
  const aw = skin.slim ? 3 : 4;
  const modern = !skin.legacy;
  const armL = { dims: [aw, 12, 4], uv: modern ? [32, 48] : [40, 16], mirror: !modern };
  return (
    <span className="wb-model" style={{ '--s': `${S}px` }}>
      <span className="wb-bob">
        <span className="wb-upper">
          <Box skin={skin} S={S} dims={[8, 12, 4]} uv={[16, 16]} left={-4 * S} top={8 * S} />
          {modern && <Box skin={skin} S={S} dims={[8, 12, 4]} uv={[16, 32]} grow={0.25} left={-4 * S} top={8 * S} />}
          <span className="wb-arm a" style={{ left: -(4 + aw) * S, top: 8 * S, width: aw * S, height: 12 * S }}>
            <Box skin={skin} S={S} dims={[aw, 12, 4]} uv={[40, 16]} />
            {modern && <Box skin={skin} S={S} dims={[aw, 12, 4]} uv={[40, 32]} grow={0.25} />}
          </span>
          <span className="wb-arm b" style={{ left: 4 * S, top: 8 * S, width: aw * S, height: 12 * S }}>
            <Box skin={skin} S={S} {...armL} />
            {modern && <Box skin={skin} S={S} dims={[aw, 12, 4]} uv={[48, 48]} grow={0.25} />}
          </span>
          <span className="wb-head" style={{ left: -4 * S, top: 0, width: 8 * S, height: 8 * S }}>
            <Box skin={skin} S={S} dims={[8, 8, 8]} uv={[0, 0]} />
            {skin.hat && <Box skin={skin} S={S} dims={[8, 8, 8]} uv={[32, 0]} grow={0.5} />}
          </span>
        </span>
      </span>
    </span>
  );
}

export default function WalkingBust({ id, size = 96, className = '' }) {
  const [state, setState] = useState({ id: null, skin: null, failed: false });
  useEffect(() => {
    let alive = true;
    setState({ id, skin: null, failed: false });
    loadSkin(id).then((skin) => alive && setState({ id, skin, failed: false })).catch(() => alive && setState({ id, skin: null, failed: true }));
    return () => { alive = false; };
  }, [id]);

  const S = size / 17.5;
  const W = Math.round(23 * S), H = Math.round(19.5 * S);
  const ready = state.id === id && state.skin;
  if (state.id === id && state.failed) return <Bust id={id} size={128} width={size} height={size} className={className} fetchPriority="high" />;
  return (
    <span className={`wb ${className}`} style={{ width: W, height: H, '--s': `${S}px` }} aria-hidden="true">
      {ready && (
        <span className="wb-stage" style={{ perspective: `${S * 70}px` }}>
          <span className="wb-origin" style={{ top: S * 1.4 }}><Model skin={state.skin} S={S} /></span>
        </span>
      )}
    </span>
  );
}
