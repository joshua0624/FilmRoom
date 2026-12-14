import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/route';
import { prisma } from '@/lib/prisma';
import { z } from 'zod';

const addPlayerSchema = z.object({
  name: z.string().trim().min(1).max(100),
  athleteId: z.string().nullable().optional(),
});

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const team = await prisma.team.findFirst({
      where: {
        id,
        OR: [
          { creatorId: session.user.id },
          {
            members: {
              some: {
                userId: session.user.id,
                isAdmin: true,
              },
            },
          },
        ],
      },
    });

    if (!team) {
      return NextResponse.json({ error: 'Team not found or unauthorized' }, { status: 404 });
    }

    const body = await request.json();
    const { name, athleteId } = addPlayerSchema.parse(body);
    // Suggest exact full-name matches only within this league. Never merge automatically.
    const candidates = await prisma.athlete.findMany({
      where: { name: { equals: name, mode: 'insensitive' },
        rosters: { some: { team: { leagueId: team.leagueId } } } },
      select: { id: true, rosters: {
        where: { team: { leagueId: team.leagueId } },
        select: { team: { select: { name: true, season: { select: { name: true } } } } },
      } },
    });
    if (athleteId === undefined && candidates.length) {
      return NextResponse.json({ matches: candidates.map(c => ({
        id: c.id, teams: c.rosters.map(r => r.team.name + ' · ' + r.team.season.name).join(', '),
      })) }, { status: 409 });
    }
    if (athleteId && !candidates.some(c => c.id === athleteId)) {
      return NextResponse.json({ error: 'Choose a matching player from this league' }, { status: 400 });
    }
    if (athleteId && await prisma.player.findFirst({ where: { athleteId, team: { seasonId: team.seasonId } } })) {
      return NextResponse.json({ error: 'Player already on a roster this season' }, { status: 409 });
    }

    const player = await prisma.player.create({
      data: {
        team: { connect: { id } },
        athlete: athleteId ? { connect: { id: athleteId } } : { create: { name } },
        name,
      },
    });

    return NextResponse.json(player, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Invalid input', details: error.issues },
        { status: 400 }
      );
    }

    console.error('Error adding player:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const team = await prisma.team.findFirst({
      where: {
        id,
        OR: [
          { creatorId: session.user.id },
          {
            members: {
              some: {
                userId: session.user.id,
              },
            },
          },
        ],
      },
    });

    if (!team) {
      return NextResponse.json({ error: 'Team not found or unauthorized' }, { status: 404 });
    }

    const players = await prisma.player.findMany({
      where: {
        teamId: id,
      },
      orderBy: {
        name: 'asc',
      },
    });

    return NextResponse.json(players);
  } catch (error) {
    console.error('Error fetching players:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

