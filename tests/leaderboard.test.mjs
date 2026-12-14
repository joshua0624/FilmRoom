import test from 'node:test';
import assert from 'node:assert/strict';
import { ranked, value, playerClips, reelSelection, allPlays } from '../lib/leaderboard.ts';
const rows = [
  { playerId: '1', playerName: 'One', gamesPlayed: 8, goals: 14, assists: 4 },
  { playerId: '2', playerName: 'Two', gamesPlayed: 2, goals: 4, assists: 5 },
];
test('headers reverse rankings without changing source rows', () => {
  for (const [key, top] of Object.entries({
    goals: '1',
    assists: '2',
    combined: '1',
    gamesPlayed: '1',
    goalsPerGame: '2',
    assistsPerGame: '2',
    combinedPerGame: '2',
  })) {
    assert.equal(ranked(rows, { key, ascending: false })[0].playerId, top);
    assert.notEqual(ranked(rows, { key, ascending: true })[0].playerId, top);
  }
  assert.equal(rows[0].playerId, '1');
  assert.equal(value(rows[1], 'combinedPerGame'), 4.5);
});
test('rates sort before rounding and handle zero appearances', () => {
  const a = { ...rows[0], goals: 100, gamesPlayed: 1000 },
    b = { ...rows[1], goals: 101, gamesPlayed: 1000 };
  assert.equal(ranked([a, b], { key: 'goalsPerGame', ascending: false })[0], b);
  assert.equal(value({ ...a, gamesPlayed: 0 }, 'combinedPerGame'), 0);
});
test('reels retain the player, side, opponent, game and chronological order', () => {
  const player = { id: 'p', name: 'Taylor' };
  const game = {
    id: 'g',
    teamAId: 'a',
    teamBId: 'b',
    season: { name: 'Winter' },
    week: 2,
    points: [
      { id: 'late', timestamp: '35.2', teamIdentifier: 'A', scorer: player },
      { id: 'early', timestamp: '6.4', teamIdentifier: 'A', assister: player },
      { id: 'other', timestamp: '10', teamIdentifier: 'B', scorer: { id: 'q', name: 'Taylor' } },
    ],
  };
  const next = {
    ...game,
    id: 'h',
    teamBId: 'c',
    points: [{ id: 'new', timestamp: 0, teamIdentifier: 'B', scorer: player }],
  };
  const plays = playerClips([game, next], 'p', 'a', 'b');
  assert.deepEqual(
    plays.map((c) => [c.id, c.kind, c.at]),
    [
      ['early', 'Assist', 6.4],
      ['late', 'Goal', 35.2],
    ],
  );
  assert.deepEqual(
    playerClips([game, next], 'p', '', 'a').map((c) => c.gameId),
    ['h'],
  );
});

test('reel direction and partner use stable identities even when two teammates share a name', () => {
  const player = { id: 'p', name: 'Lee' },
    one = { id: '1', name: 'Robin' },
    two = { id: '2', name: 'Robin' };
  const g = {
    id: 'g',
    teamAId: 'a',
    teamBId: 'b',
    season: { name: 'Winter' },
    week: 1,
    points: [
      [player, one],
      [one, player],
      [player, two],
      [player, null],
    ].map(([scorer, assister], i) => ({
      id: String(i),
      teamIdentifier: 'A',
      timestamp: i,
      scorer,
      assister,
    })),
  };
  const clips = playerClips([g], 'p');
  const filter = { ...allPlays, partner: '1' };
  assert.deepEqual(
    reelSelection(clips, filter).queue.map((c) => c.id),
    ['0', '1'],
  );
  assert.deepEqual(
    reelSelection(clips, { ...filter, kind: 'Goal' }).queue.map((c) => c.id),
    ['0'],
  );
  assert.deepEqual(
    reelSelection(clips, { ...filter, kind: 'Assist' }).queue.map((c) => c.id),
    ['1'],
  );
  assert.equal(reelSelection(clips, { ...allPlays, kind: 'Goal' }).queue.length, 3);
});
test('week, team and opponent filters narrow clips and clear impossible selections', () => {
  const g = {
    id: 'g',
    teamAId: 'a',
    teamBId: 'b',
    season: { name: 'Winter' },
    week: 1,
    points: [
      {
        id: 'x',
        teamIdentifier: 'A',
        timestamp: 30,
        scorer: { id: 'p' },
        assister: { id: 'q', name: 'Pat' },
      },
    ],
  };
  const h = {
    ...g,
    id: 'h',
    week: 2,
    teamBId: 'c',
    points: [{ ...g.points[0], id: 'y', assister: null }],
  };
  const clips = playerClips([g, h], 'p');
  for (const change of [{ week: '2' }, { opponent: 'c' }]) {
    const result = reelSelection(clips, { ...allPlays, team: 'a', game: 'g', partner: 'q', ...change });
    assert.deepEqual(
      result.queue.map((c) => c.id),
      ['y'],
    );
    assert.equal(result.filters.partner, '');
    assert.equal(result.filters.game, '');
  }
});
