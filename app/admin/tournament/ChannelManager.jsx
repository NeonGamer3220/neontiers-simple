'use client';
import { useEffect, useMemo, useState } from 'react';
import { api } from './tmApi';

const LIVE = ['pending', 'open', 'reported', 'disputed'];
const TK_TEXT = { open: 'nyitott', closed: 'lezárt' };

// Csatorna kezelés egy tournamenthez: újragenerálás (összes / specifikus) vagy törlés (összes / specifikus / lezártak).
export default function ChannelManager({ t, onClose, run, busy, confirm }) {
  const [detail, setDetail] = useState(null);
  const [err, setErr] = useState(null);
  const [tab, setTab] = useState(t.status === 'running' ? 'regen' : 'delete');
  const [regen, setRegen] = useState('missing');   // missing | all | match
  const [del, setDel] = useState('closed');        // all | closed | match
  const [matchId, setMatchId] = useState('');
  const [force, setForce] = useState(false);

  useEffect(() => {
    api(`/api/admin/tournaments?id=${t.id}`).then((r) => (r.ok ? setDetail(r) : setErr(r.error)));
  }, [t.id]);

  const names = useMemo(() => Object.fromEntries((detail?.entries || []).map((x) => [x.discord_id, x.mc_name])), [detail]);
  const nm = (id) => (id ? names[id] || `#${id}` : '—');
  const all = detail?.matches || [];
  const liveMatches = all.filter((m) => LIVE.includes(m.status) && m.p1 && m.p2);
  const withChannel = all.filter((m) => m.ticket);
  const closedCount = withChannel.filter((m) => m.ticket.status === 'closed').length;
  const pool = tab === 'regen' ? liveMatches : withChannel;
  const label = (m) => `#${m.id} · ${m.round}. kör · ${nm(m.p1)} vs ${nm(m.p2)} · csatorna: ${m.ticket ? TK_TEXT[m.ticket.status] || m.ticket.status : 'nincs'}`;
  const scope = tab === 'regen' ? regen : del;
  const needMatch = scope === 'match';

  const submit = async () => {
    if (needMatch && !matchId) return;
    const base = { tournament_id: t.id };
    if (tab === 'regen') {
      const body = { action: 'retickets', ...base };
      if (regen === 'match') { body.match_id = Number(matchId); if (force) body.force = true; }
      if (regen === 'all') body.force = true;
      const msg = regen === 'missing'
        ? 'Minden élő meccshez, aminek nincs (vagy törölve lett) a csatornája, új privát csatorna készül. A működőkhöz nem nyúl.'
        : regen === 'all'
          ? 'Minden élő meccs csatornája törlődik és újra létrejön, a működőké is. A régi csatornák logja a log csatornába kerül, de a játékosok ott lévő üzenetei elérhetetlenek lesznek.'
          : `A kiválasztott meccs csatornája újra létrejön${force ? ' (a működő csatorna is törlődik, a logja a log csatornába kerül)' : ' (ha még működik, nem nyúl hozzá)'}.`;
      if (!(await confirm({ title: 'Csatornák újragenerálása', message: `${t.name}: ${msg}`, confirmLabel: 'Újragenerálás', danger: regen !== 'missing' && (regen === 'all' || force) }))) return;
      if (await run(body)) onClose();
      return;
    }
    const body = { action: 'chdelete', scope: del, ...base };
    if (del === 'match') body.match_id = Number(matchId);
    const what = { all: `az összes meccs csatornája (${withChannel.length} db, az élők is)`, closed: `a lezárt ticketek csatornái (kb. ${closedCount} db)`, match: 'a kiválasztott meccs csatornája' }[del];
    if (!(await confirm({ title: 'Csatornák törlése', message: `${t.name}: törlődik ${what}. A nyitott csatornák logja előtte a log csatornába kerül. Ez nem vonható vissza.`, confirmLabel: 'Törlés' }))) return;
    if (await run(body)) onClose();
  };

  const radio = (value, cur, set, title, sub, disabled) => (
    <label key={value} className="adm-prow" style={{ justifyContent: 'flex-start', alignItems: 'flex-start', gap: 12, margin: '10px 0', cursor: disabled ? 'not-allowed' : 'pointer', opacity: disabled ? 0.5 : 1 }}>
      <input type="radio" name={`scope-${tab}`} checked={cur === value} disabled={disabled} onChange={() => { set(value); setMatchId(''); }} style={{ marginTop: 4 }} />
      <span><strong>{title}</strong><small className="adm-muted" style={{ display: 'block' }}>{sub}</small></span>
    </label>
  );

  const canRegen = t.status === 'running';
  const disabledSubmit = busy || !detail || (tab === 'regen' && !canRegen) || (needMatch && !matchId)
    || (tab === 'regen' && regen !== 'match' && !liveMatches.length) || (tab === 'delete' && del !== 'match' && !(del === 'closed' ? closedCount : withChannel.length));

  return (
    <div className="adm-modalBg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="adm-modal" style={{ maxWidth: 640, maxHeight: '92vh', overflowY: 'auto' }}>
        <h2>Csatorna kezelés</h2>
        <p className="adm-muted">{t.name} (#{t.id}) · a műveletet a Discord bot hajtja végre.</p>
        <div className="adm-seg" style={{ margin: '14px 0 8px' }}>
          <button type="button" className={tab === 'regen' ? 'on' : ''} onClick={() => { setTab('regen'); setMatchId(''); }}>Újragenerálás</button>
          <button type="button" className={tab === 'delete' ? 'on' : ''} onClick={() => { setTab('delete'); setMatchId(''); }}>Törlés</button>
        </div>

        {err && <p className="adm-err">{err}</p>}
        {!detail && !err && <p className="adm-muted">Betöltés...</p>}

        {detail && tab === 'regen' && (
          <>
            {!canRegen && <p className="adm-note">Újragenerálni csak folyamatban lévő tournament csatornáit lehet.</p>}
            {radio('missing', regen, setRegen, 'Összes – csak a hiányzók', `Az élő meccsek közül (${liveMatches.length}) csak azokhoz készül csatorna, amiknek nincs vagy törölve lett.`, !canRegen)}
            {radio('all', regen, setRegen, 'Összes – mindegyik újra', 'A működő csatornák is törlődnek és újra létrejönnek (logjuk a log csatornába kerül).', !canRegen)}
            {radio('match', regen, setRegen, 'Specifikus meccs', 'Egyetlen élő meccs csatornája.', !canRegen)}
          </>
        )}
        {detail && tab === 'delete' && (
          <>
            {radio('closed', del, setDel, 'Lezártak', `A lezárt ticketek csatornái (kb. ${closedCount} db), az élő meccsekhez nem nyúl.`)}
            {radio('match', del, setDel, 'Specifikus meccs', 'Egyetlen meccs csatornája.')}
            {radio('all', del, setDel, 'Összes', `Minden meccs csatornája (${withChannel.length} db), az élőké is. Élő meccsnél az újragenerálás pótolja.`)}
          </>
        )}

        {detail && needMatch && (
          <>
            <label className="adm-label">Meccs</label>
            <select className="adm-input" value={matchId} onChange={(e) => setMatchId(e.target.value)}>
              <option value="">Válassz meccset...</option>
              {pool.map((m) => <option key={m.id} value={m.id}>{label(m)}</option>)}
            </select>
            {!pool.length && <small className="adm-muted">Nincs választható meccs.</small>}
            {tab === 'regen' && (
              <label className="adm-prow" style={{ justifyContent: 'flex-start', marginTop: 12, cursor: 'pointer' }}>
                <input type="checkbox" className="adm-check" checked={force} onChange={(e) => setForce(e.target.checked)} />
                <span>A működő csatornát is cserélje le</span>
              </label>
            )}
          </>
        )}

        <div className="adm-prow">
          <button type="button" className="adm-btn soft" onClick={onClose}>Mégse</button>
          <button type="button" className={'adm-btn' + (tab === 'delete' ? ' danger' : '')} disabled={disabledSubmit} onClick={submit}>{tab === 'regen' ? 'Újragenerálás' : 'Törlés'}</button>
        </div>
      </div>
    </div>
  );
}
