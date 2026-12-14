'use client';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { useSession } from 'next-auth/react';
import { House, Clapperboard, ChartNoAxesColumn, UserRound, Settings, ChevronLeft } from 'lucide-react';
import { SignOutButton } from '../auth/SignOutButton';
import { LeagueSelector } from '../leagues/LeagueSelector';

const tabs = [
  ['/', 'Home', House],
  ['/sessions', 'Film', Clapperboard],
  ['/stats', 'Stats', ChartNoAxesColumn],
  ['/profile', 'Profile', UserRound],
] as const;
export function Navigation({
  showBackButton,
  backHref,
}: {
  showBackButton?: boolean;
  backHref?: string;
}) {
  const path = usePathname();
  const { data } = useSession();
  return (
    <header className="site sticky top-0 z-50 border-b border-border bg-bg-primary">
      <div className="between mx-auto max-w-[1328px] px-4 md:px-6 h-16">
        {showBackButton && (
          <Link aria-label="Back" href={backHref || '/'}>
            <ChevronLeft />
          </Link>
        )}
        <Link className="brand" href="/">
          <svg width="33" height="26" viewBox="0 0 33 26" fill="none" stroke="#70e7cf" strokeWidth="2.2">
            <g transform="rotate(-27 16 13)">
              <ellipse cx="16" cy="11" rx="14" ry="5" />
              <path d="M2 11v4a14 5 0 0 0 28 0v-4" />
            </g>
          </svg>
          FilmRoom
        </Link>
        <nav className="railnav">
          {tabs.map(([url, title, Icon]) => (
            <Link
              key={url}
              href={url}
              aria-current={(url === '/' ? path === url : path.startsWith(url)) ? 'page' : undefined}
            >
              <Icon size={17} />
              {title}
            </Link>
          ))}
        </nav>
        <div className="relative ml-auto flex gap-2 items-center">
          <span className="hidden lg:block text-sm text-text-secondary">{data?.user.name}</span>
          <details className="relative">
            <summary className="p-3 cursor-pointer list-none" aria-label="Settings">
              <Settings size={19} />
            </summary>
            <div className="absolute top-full right-0 w-72 grid gap-4 p-5 bg-bg-secondary border border-border rounded shadow-xl">
              <strong>{data?.user.name}</strong>
              <LeagueSelector />
              {!data?.user.isRoster && (
                <>
                  <Link href="/leagues">Leagues & seasons</Link>
                  <Link href="/teams">Teams & rosters</Link>
                </>
              )}
              <SignOutButton />
            </div>
          </details>
        </div>
      </div>
    </header>
  );
}
