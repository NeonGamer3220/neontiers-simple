'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useConfirm } from '../Confirm';
import { postPanel } from './post';

const roleLabel = (r) => ({ tester: 'Teszter', moderator: 'Moderátor', regulator: 'Regulátor', manager: 'Manager', coowner: 'Co-owner', admin: 'Admin' }[r] || r);

export default function SessionsCard({ accounts, me }) {
  const router = useRouter();
  const [confirm, confirmEl] = useConfirm();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  const run = async (body, okText) => {
    setBusy(true); setMsg(null);
    const r = await postPanel(body);
    setBusy(false);
    setMsg(r.ok ? { ok: true, text: okText } : { ok: false, text: r.error });
    if (r.ok) router.refresh();
  };
  const below = accounts.filter((a) => a.role === 'regulator' || a.role === 'moderator' || a.role === 'tester').length;

  return (
    <section className="adm-card">
      {confirmEl}
      <div className="adm-ctl">
        <div>
          <h2 className="adm-h">Kijelentkeztetés</h2>
          <p className="adm-muted">Azonnal érvényteleníti a kiválasztott fiók(ok) munkamenetét, a következő kérésüknél újra be kell lépniük. Karbantartás indítása előtt hasznos, mert a bent lévők így azonnal kikerülnek.</p>
        </div>
        <div className="adm-ctlSide">
          <button type="button" className="adm-btn danger" disabled={busy || below === 0} onClick={async () => { if (await confirm({ title: 'Mindenki kijelentkeztetése?', message: 'Az összes regulátor és teszter fiók kijelentkezik. A managereket és az adminokat ez nem érinti.', confirmLabel: 'Kijelentkeztetés' })) run({ action: 'revoke', scope: 'below' }, 'Minden regulátor és teszter kijelentkeztetve.'); }}>Minden regulátor és teszter</button>
        </div>
      </div>
      {msg && <p className={msg.ok ? 'adm-ok' : 'adm-err'} style={{ marginTop: 14 }}>{msg.text}</p>}
      <div className="adm-scroll" style={{ marginTop: 14 }}>
        <table className="adm-table">
          <thead><tr><th>Fiók</th><th>Szerepkör</th><th /></tr></thead>
          <tbody>
            {accounts.map((a) => (
              <tr key={a.username}>
                <td>{a.display_name || a.username}{a.username === me && ' (te)'}</td>
                <td><span className={'adm-pill role-' + a.role}>{roleLabel(a.role)}</span></td>
                <td className="num">{a.username !== me && <button type="button" className="adm-btn soft" disabled={busy} onClick={async () => { if (await confirm({ title: `${a.display_name || a.username} kijelentkeztetése?`, message: 'A fiók munkamenete azonnal érvénytelen lesz.', confirmLabel: 'Kijelentkeztetés' })) run({ action: 'revoke', scope: 'user', username: a.username }, `${a.display_name || a.username} kijelentkeztetve.`); }}>Kijelentkeztetés</button>}</td>
              </tr>
            ))}
            {accounts.length === 0 && <tr><td colSpan={3} className="adm-empty">Nincs fiók.</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  );
}
