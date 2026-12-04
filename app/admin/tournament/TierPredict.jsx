'use client';
import { useEffect, useMemo, useState } from 'react';
import { api, post } from './tmApi';

const CHANGE = {
  new: ['Új tier', 'active'], up: ['Emelés', 'active'], same: ['Változatlan', ''],
  lower: ['Nem csökkentjük', 'open'], skip: ['Kihagyva', 'idle'], none: ['Nincs javaslat', 'idle'],
};

// Tier javaslat egy befejezett tournamenthez. Semmi nem íródik automatikusan: a manager áttekinti, szerkeszti a sorokat,
// jóváhagyja, és csak a „Rögzítés” gomb után kerülnek be a tierek.
export default function TierPredict({ t, onClose, confirm, onDone }) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  const [rows, setRows] = useState([]);
  const [reviewed, setReviewed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);

  useEffect(() => {
    api(`/api/admin/tournaments?predict=${t.id}`).then((r) => {
      if (!r.ok) return setErr(r.error);
      setData(r);
      setRows(r.rows.map((x) => ({ ...x, tier: x.suggested || '', sel: x.selected })));
    });
  }, [t.id]);

  const set = (id, patch) => setRows((rs) => rs.map((r) => (r.discord_id === id ? { ...r, ...patch } : r)));
  const chosen = useMemo(() => rows.filter((r) => r.sel && r.tier), [rows]);
  const changed = chosen.filter((r) => r.tier !== r.suggested).length;

  const save = async () => {
    const msg = `${chosen.length} játékos tierje íródik be (${t.mode}). A rögzítés a meglévő tier helyére kerül, bekerül az eredmény-bejelentések közé, és LT3 alatti tiernél 30 napos cooldown indul. ${changed ? `${changed} sort te módosítottál a javaslathoz képest.` : ''}`;
    if (!(await confirm({ title: 'Tierek rögzítése', message: msg, confirmLabel: 'Rögzítés', danger: false }))) return;
    setBusy(true);
    const r = await post({ action: 'applyTiers', tournament_id: t.id, items: chosen.map((x) => ({ discord_id: x.discord_id, tier: x.tier, current: x.current })) });
    setBusy(false);
    if (!r.ok) return setErr(r.error);
    setErr(null);
    setResult(r);
    onDone?.();
  };

  return (
    <div className="adm-modalBg" onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <div className="adm-modal bf">
        <h2>Tier javaslat</h2>
        <p className="adm-muted">{t.name} (#{t.id}) · {t.mode}. A javaslat a megnyert meccsek számából jön (0 → LT5, 1 → HT5, 2 → LT4, 3 → HT4, 4+ → LT3). Legalább 32 résztvevős tournament győztesének LT2 is javasolt, de ezt innen nem lehet rögzíteni. Walkover, DQ és bye nem számít. HT3 vagy afeletti tier csak a magas eredmény űrlappal adható ki. A meglévő tiert nem csökkentjük.</p>

        {err && <p className="adm-err">{err}</p>}
        {!data && !err && <p className="adm-muted">Betöltés...</p>}

        {result ? (
          <>
            <p className="adm-ok">{result.applied} tier rögzítve.</p>
            {[...result.skipped, ...result.failed].map((x, i) => <p key={i} className="adm-err">{x.mc_name}: {x.reason}</p>)}
            <div className="adm-prow"><button type="button" className="adm-btn" onClick={onClose}>Bezár</button></div>
          </>
        ) : data && (
          <>
            <div className="adm-scroll">
              <table className="adm-table">
                <thead><tr><th /><th>Minecraft név</th><th>Helyezés</th><th className="num">Győz.–Vesz.</th><th>Jelenlegi</th><th>Rögzítendő tier</th><th>Állapot</th></tr></thead>
                <tbody>
                  {rows.map((r) => {
                    const [text, cls] = CHANGE[r.change] || ['', ''];
                    return (
                      <tr key={r.discord_id}>
                        <td><input type="checkbox" className="adm-check" checked={r.sel} disabled={!r.suggested} onChange={(e) => set(r.discord_id, { sel: e.target.checked })} /></td>
                        <td className="key">{r.mc_name}</td>
                        <td>{r.placement}</td>
                        <td className="num">{r.wins}–{r.losses}</td>
                        <td>{r.current || <span className="adm-muted">nincs</span>}</td>
                        <td>
                          <select className="adm-input sm" value={r.tier} disabled={!r.suggested} onChange={(e) => set(r.discord_id, { tier: e.target.value, sel: true })}>
                            {!r.suggested && <option value="">—</option>}
                            {data.tiers.map((x) => <option key={x} value={x}>{x}{x === r.suggested ? ' (javaslat)' : ''}</option>)}
                          </select>
                        </td>
                        <td><span className={'adm-pill ' + cls}>{text}</span>{r.note && <small className="adm-muted" style={{ display: 'block', whiteSpace: 'normal', maxWidth: 260 }}>{r.note}</small>}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <label className="adm-prow" style={{ justifyContent: 'flex-start', marginTop: 16, cursor: 'pointer' }}>
              <input type="checkbox" className="adm-check" checked={reviewed} onChange={(e) => setReviewed(e.target.checked)} />
              <span>Áttekintettem a listát, a kijelölt sorok tierjeit rögzíteni szeretném.</span>
            </label>
            <div className="adm-prow">
              <span className="adm-muted" style={{ marginRight: 'auto' }}>{chosen.length} kijelölve / {rows.length}</span>
              <button type="button" className="adm-btn soft" onClick={onClose} disabled={busy}>Mégse</button>
              <button type="button" className="adm-btn green" disabled={busy || !reviewed || !chosen.length} onClick={save}>Rögzítés ({chosen.length})</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
