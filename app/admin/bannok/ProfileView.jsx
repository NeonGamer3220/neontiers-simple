// Moderációs előzmény és ban oldal nézetei (szerveroldali komponensek, csak admin+ oldalakból használjuk).
import Link from 'next/link';
import { headUrl } from '../../../lib/head';
import BanActions from './BanActions';
import ProfileSearch from './ProfileSearch';

const DT = { timeZone: 'Europe/Budapest', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' };
const D_ONLY = { timeZone: 'Europe/Budapest', year: 'numeric', month: '2-digit', day: '2-digit' };
export const dt = (iso) => (iso ? new Date(iso).toLocaleString('hu-HU', DT) : '–');
const dOnly = (iso) => (iso ? new Date(iso).toLocaleDateString('hu-HU', D_ONLY) : '–');
const parts = (iso) => {
  const d = new Date(iso);
  const f = (o) => d.toLocaleString('hu-HU', { timeZone: 'Europe/Budapest', ...o });
  return { year: f({ year: 'numeric' }), day: f({ month: '2-digit', day: '2-digit' }), time: f({ hour: '2-digit', minute: '2-digit' }) };
};
const clip = (s, n = 170) => { const t = String(s || ''); return t.length > n ? `${t.slice(0, n - 1)}…` : t; };
const STATE = { active: ['Aktív kitiltás', 'active'], lifted: ['Feloldva', 'lifted'], expired: ['Lejárt', 'expired'] };

function age(ms) {
  const days = Math.floor((Date.now() - ms) / 86400000);
  if (days >= 365) return `${Math.floor(days / 365)} éves`;
  if (days >= 30) return `${Math.floor(days / 30)} hónapos`;
  return `${days} napos`;
}

const ICONS = {
  req: 'M12 5v14M5 12h14',
  ok: 'M5 12.5l4.5 4.5L19 7.5',
  bad: 'M6 6l12 12M18 6L6 18',
  ban: 'M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6l7-3zM8.5 8.5l7 7',
  edit: 'M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4',
  lift: 'M7 11V8a5 5 0 019.6-2M5 11h14v9H5z',
  mute: 'M12 7v5l3 2M12 3a9 9 0 100 18 9 9 0 000-18z',
  appeal: 'M4 5h16v11H9l-5 4V5z',
  search: 'M11 4a7 7 0 100 14 7 7 0 000-14zM20 20l-4-4',
};
export function Icon({ name }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICONS[name] || ICONS.req} /></svg>;
}

export function Who({ name, uuid, size = 88 }) {
  return <img className="bp-avatar" src={headUrl(uuid || name || 'MHF_Steve', 128)} alt="" width={size} height={size} />;
}

function Item({ k, children, mono }) {
  if (children === null || children === undefined || children === '' || children === false) return null;
  return <div className="bp-item"><dt>{k}</dt><dd className={mono ? 'bp-mono' : undefined}>{children}</dd></div>;
}

// --- Események: színkódolt idővonal ---
export function Events({ events, empty = 'Még nincs rögzített esemény.' }) {
  if (!events?.length) return <p className="bp-empty">{empty}</p>;
  let prevYear = null;
  return (
    <ol className="bp-tl">
      {events.map((e, i) => {
        const t = parts(e.at);
        const showYear = t.year !== prevYear; prevYear = t.year;
        return (
          <li key={i} className="bp-ev" data-tone={e.tone || 'req'}>
            <div className="bp-evT"><b>{t.day}</b><small>{showYear ? `${t.year} · ` : ''}{t.time}</small></div>
            <div className="bp-evN"><span className="bp-dot"><Icon name={e.tone === 'req' || !ICONS[e.tone] ? 'req' : e.tone} /></span></div>
            <div className="bp-evB">
              <b>{e.title}</b>
              {e.who && <span className="bp-who"><i aria-hidden="true">{String(e.who).trim().slice(0, 1).toUpperCase()}</i>{e.who}</span>}
              {e.note && <p className="bp-quote">{e.note}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

// --- A ban "ítélete": hol tart az idő ---
function Sentence({ b }) {
  if (!b.expires_at) {
    return (
      <div className="bp-sentence" aria-label="Végleges kitiltás">
        <div className="bp-track perm"><span style={{ width: '100%' }} /></div>
        <div className="bp-sentenceL"><span>Életbe lépett {dOnly(b.created_at)}</span><b>Végleges</b></div>
      </div>
    );
  }
  const start = Date.parse(b.created_at), end = Date.parse(b.expires_at);
  const stop = b.state === 'lifted' && b.lifted_at ? Date.parse(b.lifted_at) : Date.now();
  const pct = Math.max(2, Math.min(100, Math.round(((stop - start) / (end - start)) * 100)));
  const right = b.state === 'active' ? `még ${b.daysLeft} nap` : b.state === 'lifted' ? `feloldva ${dOnly(b.lifted_at)}` : 'lejárt';
  return (
    <div className="bp-sentence">
      <div className="bp-track" role="img" aria-label={`A kitiltás ${pct}%-a telt el`}><span style={{ width: `${pct}%` }} /></div>
      <div className="bp-sentenceL"><span>Életbe lépett {dOnly(b.created_at)}</span><span>Lejár {dOnly(b.expires_at)}</span><b>{right}</b></div>
    </div>
  );
}

// --- Automatikus ellenőrzés ---
export function Check({ check, discord, player }) {
  const danger = Boolean(check.banner);
  return (
    <section className="bp-panel">
      <div className="bp-panelH"><h2>Automatikus ellenőrzés</h2></div>
      <p className="bp-hint">Források: Discord, összekötés, ticketek, tierek, nevek. IP- és skin-adat ebben a rendszerben nincs, azokat nem vizsgáljuk.</p>
      <div className={'bp-verdict ' + (danger ? 'danger' : 'ok')}>
        <span className="bp-verdictI"><Icon name={danger ? 'ban' : 'ok'} /></span>
        <b>{danger ? check.banner : 'Nincs észlelt kapcsolat másik fiókkal'}</b>
      </div>
      {check.candidates.length > 0 && (
        <div className="bp-cands">
          {check.candidates.map((c, i) => (
            <div key={i} className="bp-cand">
              <div className="bp-candH"><b>{c.title}</b><span className={'bp-chip ' + (c.strength === 'Erős' ? 'red' : 'orange')}>{c.strength}</span></div>
              <p>{c.text}</p>
              <small>{c.sub}</small>
            </div>
          ))}
        </div>
      )}
      <div className="bp-three">
        <div>
          <h3>Discord</h3>
          <dl className="bp-dl one">
            <Item k="Fiók">{discord.username ? `${discord.username}${discord.display && discord.display !== discord.username ? ` (${discord.display})` : ''}` : <span className="bp-mute">{discord.configured ? 'nem érhető el' : 'a Discord kapcsolat nincs beállítva'}</span>}<span className="bp-mono bp-sub2">{discord.id}</span></Item>
            <Item k="Létrehozva">{dOnly(new Date(discord.createdMs).toISOString())} <span className="bp-mute">({age(discord.createdMs)})</span></Item>
            <Item k="Szerveren">{discord.inGuild === null ? null : discord.inGuild ? (discord.joinedAt ? `igen, ${dOnly(discord.joinedAt)} óta` : 'igen') : 'nem'}</Item>
            <Item k="Összekötés">{player ? `${player.mc_name} · ${dOnly(player.linked_at)}` : 'nincs összekötve'}</Item>
            {discord.roles?.length > 0 && <Item k="Rangok"><span className="bp-roles">{discord.roles.map((r) => <span key={r} className="bp-chip">{r}</span>)}</span></Item>}
          </dl>
        </div>
        <div>
          <h3>Idővonal</h3>
          <ul className="bp-mini">{check.timeline.map((t, i) => <li key={i}><span>{dOnly(t.at)}</span>{t.text}</li>)}</ul>
        </div>
        <div>
          <h3>Tierek</h3>
          {check.tiers.length ? <div className="bp-roles">{check.tiers.map((t) => <span key={t.gamemode} className="bp-chip purple">{t.gamemode} · {t.tier}</span>)}</div> : <p className="bp-mute">nincs tierje</p>}
          <h3 style={{ marginTop: 18 }}>Ticketek <span className="bp-count">{check.tickets.total}</span></h3>
          <p className="bp-mute" style={{ fontSize: 13.5 }}>{check.tickets.counts.length ? check.tickets.counts.map((c) => `${c.n} ${c.label}`).join(', ') : 'nincs ticket'}</p>
          <ul className="bp-mini">{check.tickets.recent.map((t, i) => <li key={i}><span>{dOnly(t.at)}</span>{t.type}{t.mc ? ` · ${t.mc}` : ''}{t.gamemode ? ` · ${t.gamemode}` : ''}{t.outcome ? ` · ${t.outcome}` : ''}</li>)}</ul>
        </div>
      </div>
    </section>
  );
}

function Panel({ title, count, children, hint }) {
  return (
    <section className="bp-panel">
      <div className="bp-panelH"><h2>{title}</h2>{count !== undefined && <span className="bp-count">{count}</span>}</div>
      {hint && <p className="bp-hint">{hint}</p>}
      {children}
    </section>
  );
}

// --- Moderációs előzmény oldal ---
export function ProfilePageView({ p }) {
  const name = p.player?.mc_name || p.names[0]?.name || p.discord.display || 'Ismeretlen játékos';
  const live = p.bans.find((b) => b.live);
  const activeStrikes = p.strikes.filter((s) => s.status === 'active').length;
  const pendingChg = p.changes.filter((c) => c.status === 'pending');
  return (
    <div className="bp-page" data-state={live ? 'active' : p.bans.length ? 'expired' : 'lifted'}>
      <Link href="/admin/bannok" className="bp-back">Vissza a Bannokhoz</Link>
      <header className="bp-hero" data-state={live ? 'active' : p.bans.length ? 'expired' : 'lifted'}>
        <div className="bp-heroMain">
          <Who name={name} uuid={p.player?.mc_uuid} />
          <div className="bp-heroT">
            <div className="bp-state"><span className="bp-pill">{live ? 'Jelenleg kitiltva' : 'Nincs aktív kitiltás'}</span></div>
            <h1 className="bp-name">{name}</h1>
            <p className="bp-sub">Moderációs előzmény · Discord ID <span className="bp-mono">{p.id}</span> alapján, a névváltásoktól függetlenül</p>
          </div>
          <div className="bp-heroSide">
            <Link className="adm-btn soft" href={`/admin/jatekosok?q=${encodeURIComponent(p.id)}`}>Játékos panel</Link>
          </div>
        </div>
        <ProfileSearch initial="" compact />
      </header>

      <div className="bp-tiles">
        <div className="bp-tile" data-tone={p.bans.length ? 'ban' : 'ok'}><b>{p.bans.length}</b><span>kitiltás összesen</span></div>
        <div className="bp-tile" data-tone={live ? 'ban' : 'ok'}><b>{live ? 'Igen' : 'Nem'}</b><span>{live ? (live.expires_at ? `aktív, lejár ${dOnly(live.expires_at)}` : 'aktív, végleges') : 'jelenleg nincs kitiltva'}</span></div>
        <div className="bp-tile" data-tone={activeStrikes ? 'edit' : 'ok'}><b>{p.strikes.length}</b><span>strike{activeStrikes ? ` (${activeStrikes} aktív)` : ''}</span></div>
        <div className="bp-tile" data-tone="appeal"><b>{p.appeals.length}</b><span>fellebbezés</span></div>
      </div>

      <div className="bp-cols">
        <div className="bp-main">
          <Panel title="Kitiltások és kérelmek" count={p.bans.length + p.openRequests.length + pendingChg.length}>
            {!p.bans.length && !p.openRequests.length && !pendingChg.length && <p className="bp-empty">Nincs rögzített kitiltás vagy kérelem.</p>}
            <div className="bp-rows">
              {p.bans.map((b) => (
                <Link key={b.id} href={`/admin/bannok/${b.id}`} className="bp-row" data-state={b.state}>
                  <div className="bp-rowH"><b>#{b.id}</b><span className="bp-pill">{STATE[b.state][0]}</span><span className="bp-rowD">{b.durationDays ? `${b.durationDays} nap` : 'Végleges'}</span></div>
                  <p>{clip(b.reason)}</p>
                  <small>{dt(b.created_at)} · kérte: {b.requestedBy || '–'}{b.approvedBy ? ` · jóváhagyta: ${b.approvedBy}` : ''}</small>
                </Link>
              ))}
              {p.openRequests.map((r) => (
                <div key={'r' + r.id} className="bp-row static" data-state={r.status === 'pending' ? 'pending' : 'expired'}>
                  <div className="bp-rowH"><b>Kérelem #{r.id}</b><span className="bp-pill">{r.status === 'pending' ? 'Felülvizsgálandó' : 'Elutasítva'}</span></div>
                  <p>{clip(r.reason)}</p>
                  <small>{dt(r.created_at)} · beküldte: {r.submitted_by}{r.mod1 ? ` · moderátorok: ${r.mod1}, ${r.mod2}` : ''}</small>
                  {r.review_note && <p className="bp-quote">{r.review_note}</p>}
                </div>
              ))}
              {pendingChg.map((c) => (
                <div key={'c' + c.id} className="bp-row static" data-state="pending">
                  <div className="bp-rowH"><b>Módosítási kérelem</b><span className="bp-pill">Függőben</span></div>
                  <small>{dt(c.created_at)} · {c.kind === 'unban' ? 'feloldás' : c.kind === 'edit' ? 'módosítás' : 'újraküldés'} · {c.submitted_by}</small>
                  {c.note && <p className="bp-quote">{c.note}</p>}
                </div>
              ))}
            </div>
          </Panel>
          <Panel title="Események" count={p.events.length} hint="Minden változás, ki mikor csinálta.">
            <Events events={p.events} />
          </Panel>
        </div>

        <aside className="bp-side">
          <Panel title="Játékos">
            <dl className="bp-dl one">
              <Item k="Minecraft név">{p.player?.mc_name || <span className="bp-mute">nincs linkelt fiók</span>}</Item>
              <Item k="UUID" mono>{p.player?.mc_uuid}</Item>
              <Item k="Tierlistán">{p.player ? (live ? 'Igen, bannolt' : 'Igen') : 'Nem (nincs összekötve)'}</Item>
              <Item k="Discord">{p.discord.username || <span className="bp-mute">nem érhető el</span>}<span className="bp-mono bp-sub2">{p.id}</span></Item>
            </dl>
            <h3 className="bp-h3">Ismert nevek</h3>
            {p.names.length ? (
              <ul className="bp-names">
                {p.names.map((n) => (
                  <li key={n.name}>
                    <b>{n.name}</b>{n.current && <span className="bp-chip green">jelenlegi</span>}
                    <small>{n.sources.join(' · ')}{n.first ? ` · ${dOnly(n.first)}${n.last && n.last !== n.first ? ` – ${dOnly(n.last)}` : ''}` : ''}</small>
                  </li>
                ))}
              </ul>
            ) : <p className="bp-mute">Nincs rögzített név.</p>}
            <p className="bp-hint">A Mojang nem adja ki a korábbi neveket: csak a saját forrásainkban (tierlista, összekötés, ticketek, ban) látott nevek szerepelnek.</p>
          </Panel>

          <Panel title="Strike-ok" count={p.strikes.length} hint="Magas tesztek">
            {!p.strikes.length && <p className="bp-empty">Nincs strike bejegyzés.</p>}
            <div className="bp-rows slim">
              {p.strikes.map((s) => (
                <div key={s.id} className="bp-row static" data-state={s.status === 'active' ? 'pending' : 'expired'}>
                  <div className="bp-rowH"><b>{s.gamemode}{s.tier ? ` · ${s.tier}` : ''}</b><span className="bp-pill">{s.statusLabel}</span></div>
                  <small>{dt(s.created_at)} · {s.reasonLabel}{s.by ? ` · ${s.by}` : ''}</small>
                  {s.note && <p className="bp-quote">{clip(s.note, 200)}</p>}
                </div>
              ))}
            </div>
          </Panel>

          <Panel title="Ban fellebbezések" count={p.appeals.length} hint="Discord ticketek">
            {!p.appeals.length && <p className="bp-empty">Nincs rögzített fellebbezés.</p>}
            <div className="bp-rows slim">
              {p.appeals.map((a) => (
                <div key={a.channel_id} className="bp-row static" data-state={a.status === 'open' ? 'pending' : 'expired'}>
                  <div className="bp-rowH"><b>{dt(a.opened_at)}</b><span className="bp-pill">{a.status === 'open' ? 'Nyitott' : 'Lezárva'}</span></div>
                  <small>{[a.claimedByName ? `átvette: ${a.claimedByName}` : null, a.status === 'closed' ? `lezárta: ${a.closedByName || 'ismeretlen'}${a.closed_at ? ` · ${dt(a.closed_at)}` : ''}` : null].filter(Boolean).join(' · ') || 'még nincs átvéve'}</small>
                </div>
              ))}
            </div>
            <p className="bp-hint">A fellebbezés kimenetele nincs külön rögzítve, csak a ticket lezárása.</p>
          </Panel>

          <Panel title="Nem nyilvántartott adatok">
            <ul className="bp-bul">
              <li>Mute és timeout: a Discord kezeli, a rendszer nem tartja nyilván.</li>
              <li>Játékos-figyelmeztetés: külön nincs ilyen nyilvántartás, a kitiltások és a strike-ok fent látszanak.</li>
            </ul>
          </Panel>
        </aside>
      </div>

      <Check check={p.check} discord={p.discord} player={p.player} />
    </div>
  );
}

// --- Egy ban oldala ---
export function BanDetailView({ p, b, events, manager }) {
  const name = b.mc_name || p.player?.mc_name || 'Ismeretlen játékos';
  const [stateLabel] = STATE[b.state];
  return (
    <div className="bp-page" data-state={b.state}>
      <Link href="/admin/bannok" className="bp-back">Vissza a Bannokhoz</Link>
      <header className="bp-hero" data-state={b.state}>
        <div className="bp-heroMain">
          <Who name={name} uuid={p.player?.mc_uuid} />
          <div className="bp-heroT">
            <div className="bp-state"><span className="bp-pill">{stateLabel}</span><span className="bp-id">#{b.id}</span></div>
            <h1 className="bp-name">{name}</h1>
            <p className="bp-sub">Kitiltva {dt(b.created_at)}{b.requestedBy ? ` · kérte ${b.requestedBy}` : ''}{b.approvedBy ? ` · jóváhagyta ${b.approvedBy}` : ''}</p>
          </div>
          <div className="bp-heroSide">
            <Link className="adm-btn soft" href={`/admin/bannok/jatekos/${p.id}`}>Moderációs profil</Link>
            <Link className="adm-btn soft" href={`/admin/jatekosok?q=${encodeURIComponent(p.id)}`}>Játékos panel</Link>
          </div>
        </div>
        <Sentence b={b} />
        <BanActions discordId={p.id} active={b.live} manager={manager} />
      </header>

      <div className="bp-cols">
        <div className="bp-main">
          <Panel title="Indok">
            <blockquote className="bp-reason">{b.reason}</blockquote>
            <dl className="bp-dl">
              <Item k="Típus és időtartam">{b.durationDays ? `${b.durationDays} nap` : 'Végleges'}</Item>
              <Item k="Forrás">{b.source}</Item>
              <Item k="Kérte">{b.requestedBy}</Item>
              <Item k="Jóváhagyta">{b.approvedBy}</Item>
              <Item k="2 moderátor">{b.mod1 ? `${b.mod1}, ${b.mod2}` : null}</Item>
              <Item k="Életbe lépett">{dt(b.created_at)}</Item>
              <Item k="Lejárat">{b.expires_at ? <>{dt(b.expires_at)}{b.daysLeft !== null && <span className="bp-mute"> · még {b.daysLeft} nap</span>}</> : 'Nincs (végleges)'}</Item>
              <Item k="Feloldva">{b.lifted_at ? `${b.liftedBy || '?'} · ${dt(b.lifted_at)}` : null}</Item>
              <Item k="Módosítva">{b.edited_at ? `${b.editedBy || '?'} · ${dt(b.edited_at)}` : null}</Item>
              <Item k="Discord ID" mono>{p.id}</Item>
            </dl>
          </Panel>
          <Panel title="Események" count={events.length} hint="Minden változás, ki mikor csinálta.">
            <Events events={events} />
          </Panel>
        </div>
        <aside className="bp-side">
          <Panel title="Bizonyíték" count={b.imgUrls.length || undefined}>
            {b.imgUrls.length
              ? <div className={'bp-imgs n' + Math.min(b.imgUrls.length, 3)}>{b.imgUrls.map((u, i) => <a key={u} href={u} target="_blank" rel="noreferrer"><img src={u} alt={`Bizonyíték ${i + 1}`} loading="lazy" /></a>)}</div>
              : <p className="bp-empty">Nincs csatolt kép.</p>}
          </Panel>
          <Panel title="Ugyanez a játékos">
            <ul className="bp-bul plain">
              <li><b>{p.bans.length}</b> kitiltás összesen</li>
              <li><b>{p.strikes.length}</b> strike</li>
              <li><b>{p.appeals.length}</b> fellebbezés</li>
            </ul>
            <Link className="bp-link" href={`/admin/bannok/jatekos/${p.id}`}>Teljes moderációs előzmény</Link>
          </Panel>
        </aside>
      </div>

      <Check check={p.check} discord={p.discord} player={p.player} />
    </div>
  );
}
