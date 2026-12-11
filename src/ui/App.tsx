import React, { useEffect } from 'react';
import { useApp } from './AppContext.tsx';
import { useRoute } from './router.ts';
import { HomePage } from './pages/Home.tsx';
import { GamePage } from './pages/Game.tsx';
import { ResultsPage, ReviewPage } from './pages/Results.tsx';
import { ArchivePage } from './pages/Archive.tsx';
import { StablePage } from './pages/Stable.tsx';
import { MiniGame, MiniHub } from './pages/MiniGames.tsx';
import { AccountPage, FriendsPage, JoinPage } from './pages/Account.tsx';

export function App() {
  const { ready, settings } = useApp();
  const route = useRoute();
  const [a, b, c] = route.parts;

  useEffect(() => {
    // Light, dark, or automatic (follow the phone). Text size and motion follow the device.
    const root = document.documentElement;
    if (settings.theme === 'system') root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', settings.theme);
    root.removeAttribute('data-text');
    root.removeAttribute('data-motion');
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const paint = () => {
      const dark = settings.theme === 'dark' || (settings.theme === 'system' && mq.matches);
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#1c1b22' : '#fbf7f9');
    };
    paint();
    mq.addEventListener?.('change', paint);
    return () => mq.removeEventListener?.('change', paint);
  }, [settings.theme]);

  if (!ready) return <div className="main center muted" style={{ paddingTop: '30vh' }}>Loading…</div>;

  const inGame = a === 'game';
  let page: React.ReactNode;
  switch (a) {
    case undefined: page = <HomePage />; break;
    case 'game': page = <GamePage />; break;
    case 'results': page = <ResultsPage id={b} fresh={route.query.get('new') === '1'} />; break;
    case 'review': page = <ReviewPage id={b} index={Number(c ?? 0)} />; break;
    case 'archive': page = <ArchivePage />; break;
    case 'aviary':
    case 'stable': page = <StablePage />; break;
    case 'settings': page = <StablePage focus="settings" />; break;
    case 'account': page = <AccountPage />; break;
    case 'friends': page = <FriendsPage initialGroup={route.query.get('g') ?? undefined} />; break;
    case 'join': page = <JoinPage code={decodeURIComponent(b ?? '')} />; break;
    case 'mini': page = b ? <MiniGame id={b} /> : <MiniHub />; break;
    default: page = <div className="card center">Page not found. <a href="#/">Home</a></div>;
  }

  return (
    <div className="app">
      <main className={`main ${inGame ? 'game-main' : ''}`} id="main">
        {!inGame && location.hostname.endsWith('github.io') && (
          <div className="card small" style={{ marginBottom: 12, borderColor: 'var(--carrot)' }}>
            <strong>This game is now Fledge, at <a href="https://playfledge.netlify.app/">playfledge.netlify.app</a>.</strong>{' '}
            To bring your progress from this old address, <a href="#/account">log in or create an account</a> here first
            (it uploads everything), then log in on the new site. Or use Settings → Export backup, then Import backup there.
          </div>
        )}
        {page}
      </main>
    </div>
  );
}
