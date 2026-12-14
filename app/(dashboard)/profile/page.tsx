import { redirect } from 'next/navigation';
import { getSession } from '@/lib/session';
import { prisma } from '@/lib/prisma';
import { Navigation } from '@/components/common/Navigation';
import { Overview } from '@/components/Overview';

export default async function Profile({
  searchParams,
}: {
  searchParams: Promise<{ player?: string; season?: string }>;
}) {
  const session = await getSession();
  if (!session?.user.id) redirect('/login');
  if (session.user.isGuest) redirect('/guest');
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { roster: { select: { athleteId: true, name: true } } },
  });
  return (
    <>
      <Navigation />
      <Overview profile query={await searchParams} self={user?.roster} />
    </>
  );
}
