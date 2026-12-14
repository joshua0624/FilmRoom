'use client';

import { signOut, useSession } from 'next-auth/react';
import { LogOut } from 'lucide-react';

export const SignOutButton = () => {
  const { data } = useSession();
  const handleSignOut = () => {
    const switching = data?.user.isRoster;
    localStorage.removeItem('filmroom_active_league');
    signOut({ callbackUrl: switching ? '/login?switch=1' : '/login' });
  };

  return (
    <button
      onClick={handleSignOut}
      className="text-text-secondary hover:text-text-primary transition-colors p-2"
      aria-label={data?.user.isRoster ? 'Switch player' : 'Logout'}
    >
      {data?.user.isRoster ? "Switch player" : <LogOut className="w-5 h-5" />}
    </button>
  );
};


