'use client';
import Board from './Board';
import GmIcon from './GmIcon';
import TierColumns from './TierColumns';
import { useMode } from '../lib/modeTab';
import { gmBySlug } from '../lib/tiers';

const DiscordIcon = () => <svg viewBox="0 0 24 24" width="17" height="17" fill="currentColor" aria-hidden="true"><path d="M19.27 5.33A17.2 17.2 0 0 0 15 4l-.2.4a15.8 15.8 0 0 1 3.8 1.9 13 13 0 0 0-5-1.5h-3.2a13 13 0 0 0-5 1.5A15.8 15.8 0 0 1 9.2 4.4L9 4a17.2 17.2 0 0 0-4.27 1.33C2 9.4 1.3 13.3 1.65 17.2A17.3 17.3 0 0 0 6.9 19.9l1.1-1.8c-.6-.2-1.2-.5-1.8-.9l.4-.3a12.3 12.3 0 0 0 10.8 0l.4.3c-.6.4-1.2.7-1.8.9l1.1 1.8a17.3 17.3 0 0 0 5.25-2.7c.42-4.5-.7-8.4-3-11.9ZM8.7 14.8c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2Zm6.6 0c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2Z" /></svg>;

// Egy oldal: Összes ranglista + minden játékmód. A fül váltása nem tölt újra oldalt.
export default function HomeView({ players, modes, discord }) {
  const mode = useMode();
  const gm = mode ? gmBySlug(mode) : null;
  return (
    <section>
      <div className="info">
        {discord && <a className="pill" href={discord} target="_blank" rel="noreferrer"><DiscordIcon />Discord</a>}
      </div>
      {gm ? (
        <>
          <div className="modeHead"><GmIcon slug={gm.slug} label={gm.label} size={38} /><h1>{gm.label} tierlista</h1></div>
          <TierColumns key={gm.slug} players={modes[gm.slug] || []} />
        </>
      ) : <Board players={players} />}
    </section>
  );
}
