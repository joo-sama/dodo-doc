import React, { useEffect } from 'react';
import { useApp } from './AppContext.tsx';
import { useRoute } from './router.ts';
import { Icon } from './Icons.tsx';
import { HomePage, PlayPage } from './pages/Home.tsx';
import { GamePage } from './pages/Game.tsx';
import { ResultsPage, ReviewPage } from './pages/Results.tsx';
import { ArchivePage } from './pages/Archive.tsx';
import { SpecialtyPage } from './pages/Specialty.tsx';
import { NotebookPage } from './pages/Notebook.tsx';
import { StablePage } from './pages/Stable.tsx';
import { StatsPage } from './pages/Stats.tsx';
import { SettingsPage } from './pages/Settings.tsx';
import { BankPage, EditQuestionPage, ImportPage } from './pages/Bank.tsx';
import { MiniGame, MiniHub } from './pages/MiniGames.tsx';
import { AccountPage, FriendsPage, JoinPage } from './pages/Account.tsx';

const NAV = [
  { to: '/', label: 'Home', icon: 'home', match: (p: string) => p === '/' },
  { to: '/play', label: 'Play', icon: 'play', match: (p: string) => p === '/play' || p.startsWith('/specialty') || p.startsWith('/archive') || p.startsWith('/mini') },
  { to: '/notebook', label: 'Notebook', icon: 'book', match: (p: string) => p.startsWith('/notebook') },
  { to: '/aviary', label: 'Aviary', icon: 'stable', match: (p: string) => p.startsWith('/aviary') || p.startsWith('/stable') },
  { to: '/stats', label: 'Stats', icon: 'chart', match: (p: string) => p.startsWith('/stats') },
];

export function App() {
  const { ready, settings } = useApp();
  const route = useRoute();
  const [a, b, c] = route.parts;

  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'system') root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', settings.theme);
    root.setAttribute('data-text', settings.textSize);
    if (settings.reducedMotion === 'system') root.removeAttribute('data-motion');
    else root.setAttribute('data-motion', settings.reducedMotion);
    const dark = settings.theme === 'dark' || (settings.theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#151815' : '#f8f4ec');
  }, [settings.theme, settings.textSize, settings.reducedMotion]);

  if (!ready) return <div className="main center muted" style={{ paddingTop: '30vh' }}>Loading…</div>;

  const inGame = a === 'game';
  let page: React.ReactNode;
  switch (a) {
    case undefined: page = <HomePage />; break;
    case 'play': page = <PlayPage />; break;
    case 'game': page = <GamePage />; break;
    case 'results': page = <ResultsPage id={b} fresh={route.query.get('new') === '1'} />; break;
    case 'review': page = <ReviewPage id={b} index={Number(c ?? 0)} />; break;
    case 'archive': page = <ArchivePage />; break;
    case 'specialty': page = <SpecialtyPage />; break;
    case 'notebook': page = <NotebookPage initialTab={route.query.get('tab') ?? undefined} />; break;
    case 'aviary':
    case 'stable': page = <StablePage />; break;
    case 'stats': page = <StatsPage />; break;
    case 'settings': page = <SettingsPage />; break;
    case 'bank':
      page = b === 'edit' ? <EditQuestionPage key={c} id={decodeURIComponent(c ?? '')} query={route.query} /> : b === 'new' ? <EditQuestionPage key="new" query={route.query} /> : b === 'import' ? <ImportPage /> : <BankPage query={route.query} />;
      break;
    case 'account': page = <AccountPage />; break;
    case 'friends': page = <FriendsPage initialGroup={route.query.get('g') ?? undefined} />; break;
    case 'join': page = <JoinPage code={decodeURIComponent(b ?? '')} />; break;
    case 'mini': page = b ? <MiniGame id={b} /> : <MiniHub />; break;
    default: page = <div className="card center">Page not found. <a href="#/">Home</a></div>;
  }

  return (
    <div className={`app ${inGame ? '' : 'has-nav'}`}>
      <main className={`main ${inGame ? 'game-main' : ''}`} id="main">
        {!inGame && location.hostname.endsWith('github.io') && (
          <div className="card small" style={{ marginBottom: 12, borderColor: 'var(--carrot)' }}>
            <strong>Dodo Doc has moved to <a href="https://dodo-doc.netlify.app/">dodo-doc.netlify.app</a>.</strong>{' '}
            To bring your progress from this old address, <a href="#/account">log in or create an account</a> here first
            (it uploads everything), then log in on the new site. Or use Settings → Export backup, then Import backup there.
          </div>
        )}
        {page}
      </main>
      {!inGame && (
        <nav className="bottom-nav" aria-label="Main">
          {NAV.map((n) => (
            <a key={n.to} href={`#${n.to}`} className={n.match(route.path) ? 'on' : ''} aria-current={n.match(route.path) ? 'page' : undefined}>
              <Icon name={n.icon} size={22} />
              {n.label}
            </a>
          ))}
        </nav>
      )}
    </div>
  );
}
