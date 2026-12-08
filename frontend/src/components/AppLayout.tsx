/** Top-level app shell: header, primary navigation, and the routed outlet. */
import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { Button } from './ui';

const NAV = [
  { to: '/', label: 'Dashboard', shortLabel: 'Home', icon: 'home', end: true },
  { to: '/workout', label: 'Workout', shortLabel: 'Workout', icon: 'workout' },
  { to: '/programs', label: 'Programs', shortLabel: 'Programs', icon: 'programs' },
  { to: '/history', label: 'History', shortLabel: 'History', icon: 'history' },
  { to: '/progress', label: 'Progress', shortLabel: 'Progress', icon: 'progress' },
  { to: '/settings', label: 'Settings', shortLabel: 'Settings', icon: 'settings' },
];

function NavIcon({ name }: { name: string }) {
  const paths: Record<string, string> = {
    home: 'm3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
    workout: 'M6 4v4m0 8v4M3 8h6v8H3zm15-4v4m0 8v4m-3-12h6v8h-6zm-6 4h3',
    programs: 'M7 3v3m10-3v3M4 9h16M5 5h14a1 1 0 0 1 1 1v13H4V6a1 1 0 0 1 1-1zm3 8h3m-3 3h7',
    history: 'M3 12a9 9 0 1 0 2.64-6.36L3 8m0-5v5h5m4-1v5l3 2',
    progress: 'M4 19V5m0 14h17M7 15l4-4 3 3 6-7',
    settings: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm0-5v2m0 14v2m9-9h-2M5 12H3m15.36-6.36-1.42 1.42M7.06 16.94l-1.42 1.42m12.72 0-1.42-1.42M7.06 7.06 5.64 5.64',
  };

  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">
      <path d={paths[name]} />
    </svg>
  );
}

export function AppLayout() {
  const { user, logout } = useAuth();

  return (
    <div className="min-h-dvh bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800 bg-slate-900/40">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-3 py-3 sm:px-4 md:justify-start md:gap-4">
          <div className="flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-emerald-600 text-sm font-bold">
              W
            </span>
            <span className="text-sm font-semibold">Workout Tracker</span>
          </div>

          <nav aria-label="Primary" className="hidden flex-1 flex-wrap gap-1 md:flex">
            {NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  [
                    'rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-slate-800 text-emerald-400'
                      : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200',
                  ].join(' ')
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="flex items-center gap-1 sm:gap-3">
            {user && <span className="hidden text-sm text-slate-400 lg:inline">{user.displayName}</span>}
            <Button variant="ghost" size="sm" className="px-2 sm:px-2.5" onClick={logout}>
              Sign out
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-3 py-6 pb-28 sm:px-4 sm:py-8 md:pb-8">
        <Outlet />
      </main>

      <nav
        aria-label="Primary"
        className="fixed inset-x-0 bottom-0 z-40 flex border-t border-slate-800 bg-slate-950/95 px-1 pt-1 pb-[calc(env(safe-area-inset-bottom)+0.5rem)] shadow-[0_-8px_24px_rgba(2,6,23,0.4)] backdrop-blur md:hidden"
      >
        {NAV.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            aria-label={item.label}
            className={({ isActive }) => [
              'flex min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-lg px-0.5 py-2 text-[10px] font-medium leading-none transition-colors',
              isActive ? 'text-emerald-400' : 'text-slate-500 active:text-slate-200',
            ].join(' ')}
          >
            <NavIcon name={item.icon} />
            <span className="truncate">{item.shortLabel}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
