import Link from 'next/link';
import GmIcon from '../../../components/GmIcon';
import { adminDb, canControl, getStaffSession, roleLabel } from '../../../lib/admin';
import { discordUsernameFast } from '../../../lib/discordUser';
import { headUrl } from '../../../lib/head';
import { profileStats } from '../../../lib/profile';
import AccountSecurity from './AccountSecurity';
import DeviceManager from './DeviceManager';
import PasskeyManager from './PasskeyManager';
import { fmtPoints, tierColor, titleOf } from '../../../lib/tiers';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Fiókom | NeonTiers admin' };

const Tier = ({ tier }) => <span className="adm-tier" style={{ '--c': tierColor(tier) }}>{tier}</span>;

export default async function ProfilePage() {
  const session = await getStaffSession();
  if (!session) return null;
  const id = session.discordId || '';
  const mc = session.mcName || '';
  const db = adminDb();
  const [res, dcName] = await Promise.all([
    id ? db.from('results').select('gamemode,tier').eq('discord_id', id) : Promise.resolve({ data: [] }),
    id ? discordUsernameFast(id) : Promise.resolve(null),
  ]);
  if (res.error) console.error('profil:', res.error.message);
  const st = profileStats(res.data || []);
  const title = titleOf(st.total);

  const main = [
    ['Minecraft név', mc || 'Nincs linkelve'],
    ['Discord név', dcName ? `@${dcName}` : id ? 'Nem elérhető' : 'Nincs beállítva'],
    ['Összes pont', fmtPoints(st.total)],
    ['Tesztelt mód', String(st.count)],
    ['Legjobb tier', st.best ? <Tier tier={st.best} /> : '–'],
  ];
  const more = [
    ['Szerepkör', roleLabel(session.role)],
    ['Belépési név', session.username],
    ['Discord ID', id || 'Nincs beállítva'],
    ['Cím', <span style={{ color: title.color }}>{title.name}</span>],
  ];

  return (
    <>
      <div className="pf-actions">
        {mc && <a className="adm-btn soft" href={`/jatekosok/${encodeURIComponent(mc)}`} target="_blank" rel="noopener noreferrer">Nyilvános profil megnyitása</a>}
      </div>

      <header className="pf-top">
        <div className="pf-skin"><img src={headUrl(session.mcUuid || mc || session.username, 160, 'body')} alt="" height={108} /></div>
        <div className="pf-who">
          <h1 className="pf-name">{session.displayName}</h1>
          <div className="pf-chips"><span className="pf-role">{roleLabel(session.role)}</span></div>
        </div>
      </header>

      <div className="pf-tiles">
        {main.map(([k, v]) => <div key={k} className={'pf-tile' + (typeof v === 'string' && v.length > 11 ? ' long' : '')}><b>{v}</b><span>{k}</span></div>)}
      </div>
      <div className="pf-tiles">
        {more.map(([k, v]) => <div key={k} className={'pf-tile' + (typeof v === 'string' && v.length > 11 ? ' long' : '')}><b>{v}</b><span>{k}</span></div>)}
      </div>
      {!id && <p className="adm-note">Nincs Discord ID a fiókodhoz rendelve, ezért a pontjaid és a tiereid nem látszanak. Kérd meg a managert, hogy adja meg a Staff fiókok oldalon.</p>}
      {id && !mc && <p className="adm-note">Nincs linkelt Minecraft fiókod, ezért nem látszik a testrender. Az összekötésről a <Link href="/admin/dokumentumok#profil-osszekotes" className="dk-back">Dokumentumok</Link> között olvashatsz.</p>}

      <section className="pf-sec">
        <h2 className="adm-h">Játékmód eredmények</h2>
        {st.list.length === 0 ? <p className="adm-empty">Még nincs rögzített eredményed.</p> : (
          <div className="pf-grid">
            {st.list.map((x) => (
              <div key={x.gm.slug} className="pf-gm">
                <span className="pf-ic"><GmIcon slug={x.gm.slug} size={26} /></span>
                <div><b>{x.gm.label}</b><small>{fmtPoints(x.points)} pont</small></div>
                <Tier tier={x.tier} />
              </div>
            ))}
          </div>
        )}
      </section>

      <p className="adm-muted">Az adataidat (név, szerepkör, Discord ID) a manager vagy az admin módosíthatja a Staff fiókok oldalon.</p>

      <section className="pf-sec">
        <h2 className="adm-h">Biztonság és fiók</h2>
        <AccountSecurity username={session.username} displayName={session.displayName} mcName={mc} discordName={dcName || ''} discordId={id} devices={<DeviceManager manager={canControl(session)} />}>
          <div id="hitelesites" className="pf-stack"><PasskeyManager name={session.displayName} bare /></div>
        </AccountSecurity>
      </section>
    </>
  );
}
