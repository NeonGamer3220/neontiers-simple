'use client';
import { useState } from 'react';
import { useConfirm } from '../Confirm';

// A ban oldal gombjai. A művelet ugyanazt az API-t használja, mint a Keresés és tierek oldal:
// manager közvetlenül hajtja végre, mindenki más módosítási kérelmet küld, amit a manager fogad el.
export default function BanActions({ discordId, active, manager }) {
  const [confirm, confirmEl] = useConfirm();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  const resend = async () => {
    const ask = manager
      ? 'A bot törli a régi kitiltás üzenetet, és újra kiteszi (a játékos újra értesítést kap). Mehet?'
      : 'Az újraküldést a manager fogadja el. Beküldöd?';
    if (!(await confirm({ title: 'Discord üzenet újraküldése', message: ask, confirmLabel: manager ? 'Újraküldés' : 'Beküldés', danger: false }))) return;
    setBusy(true); setMsg(null);
    try {
      const r = await fetch('/api/admin/action', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'resendBan', discord_id: discordId }) });
      if (r.status === 401) return window.location.reload();
      const j = await r.json().catch(() => ({}));
      setMsg(r.ok ? { ok: true, text: j.pending ? 'Beküldve a managernek. Az újraküldés csak az elfogadása után történik meg.' : 'Újraküldés kérve, a bot pár másodpercen belül kiteszi.' } : { ok: false, text: j.error || 'Az újraküldés nem sikerült.' });
    } catch { setMsg({ ok: false, text: 'Hálózati hiba.' }); } finally { setBusy(false); }
  };

  if (!active) return null;
  return (
    <div className="bp-actionsW">
      {confirmEl}
      <div className="bp-actions">
        <a className="adm-btn" href={`/admin/jatekosok?q=${encodeURIComponent(discordId)}`}>Módosítás</a>
        <button type="button" className="adm-btn soft" onClick={resend} disabled={busy}>Discord üzenet újraküldése</button>
      </div>
      {msg && <p className={msg.ok ? 'adm-ok' : 'adm-err'}>{msg.text}</p>}
    </div>
  );
}
