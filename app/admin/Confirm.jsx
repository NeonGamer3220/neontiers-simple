'use client';
import { useCallback, useEffect, useRef, useState } from 'react';

export function useConfirm() {
  const [opts, setOpts] = useState(null);
  const resolver = useRef(null);

  const confirm = useCallback((o) => new Promise((resolve) => {
    resolver.current?.(false);
    resolver.current = resolve;
    setOpts(typeof o === 'string' ? { message: o } : o);
  }), []);
  const close = useCallback((v) => { resolver.current?.(v); resolver.current = null; setOpts(null); }, []);

  useEffect(() => {
    if (!opts) return undefined;
    const key = (e) => { if (e.key === 'Escape') close(false); };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [opts, close]);

  const el = opts ? (
    <div className="adm-modalBg" style={{ zIndex: 200 }} onMouseDown={(e) => e.target === e.currentTarget && close(false)}>
      <div className="adm-modal adm-confirm" role="alertdialog" aria-modal="true" aria-labelledby="adm-confirm-t">
        <h2 id="adm-confirm-t">{opts.title || 'Biztosan?'}</h2>
        <p className="adm-muted">{opts.message}</p>
        <div className="adm-prow">
          <button type="button" className="adm-btn soft" onClick={() => close(false)}>Mégse</button>
          <button type="button" className={'adm-btn' + (opts.danger === false ? '' : ' danger')} autoFocus onClick={() => close(true)}>{opts.confirmLabel || 'Megerősítés'}</button>
        </div>
      </div>
    </div>
  ) : null;
  return [confirm, el];
}
