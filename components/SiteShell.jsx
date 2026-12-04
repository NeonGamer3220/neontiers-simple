import Navbar from './Navbar';
import PlayerPopupProvider from './PlayerPopup';
import Tabs from './Tabs';

export default function SiteShell({ children, tabs = true }) {
  return (
    <PlayerPopupProvider>
      <Navbar />
      {tabs && <Tabs />}
      <main className={tabs ? undefined : 'noTabs'}><div className="mainCard">{children}</div></main>
      <footer className="foot">NeonTiers © {new Date().getFullYear()}</footer>
    </PlayerPopupProvider>
  );
}
