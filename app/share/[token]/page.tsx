import { SignOutButton } from '@/components/auth/SignOutButton';
import { SharedSessionViewer } from '@/components/sessions/SharedSessionViewer';
import { getSession } from '@/lib/session';
import Link from 'next/link';

export default async function ShareSessionPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const session = await getSession();

  return <main className="sheet">
    <div className="between mb-6"><Link href="/" className="brand">FilmRoom</Link>
    <span className="eyebrow">Viewer</span>{session ? <SignOutButton/> : <Link href="/login">Sign in</Link>}</div>
    <SharedSessionViewer shareToken={token} userId={session?.user?.id}/>
  </main>
}
