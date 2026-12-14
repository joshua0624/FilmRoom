import test from 'node:test';
import assert from 'node:assert/strict';
import { applyPoint, score } from '../lib/points.ts';
import { summarizeGames } from '../lib/stats.ts';
import { pointInput, pointCredits } from '../lib/pointInput.ts';

const red = { id: 'p1', name: 'Sam' };
const blue = { id: 'p2', name: 'Sam' };
const goal = { id: 'a', timestamp: 12, teamIdentifier: 'A', teamId: 'r', scorer: red, assister: null };
const game = {
  id: 'one', teamAId: 'r', teamBId: 'b', attendanceRecorded: true,
  attendance: [{ teamId: 'r', athlete: red }, { teamId: 'b', athlete: blue }],
  points: [goal],
};
const summary = (games, team = null, opponent = null) => summarizeGames(games, team, opponent, 'combined');

test('HTTP and socket echoes are idempotent, edits reorder and removals affect the total', () => {
  const other = { id: 'b', timestamp: 5, teamIdentifier: 'B' };
  const points = applyPoint(applyPoint([goal], other, true), goal, true);
  assert.deepEqual(points.map(p => p.id), ['b', 'a']);
  assert.deepEqual(score(points, 5), { A: 0, B: 1 });
  assert.deepEqual(score(points), { A: 1, B: 1 });
  const changed = applyPoint(points, { ...goal, timestamp: 0, teamIdentifier: 'B' });
  assert.equal(changed[0].id, 'a');
  assert.deepEqual(score(applyPoint(changed, 'b')), { A: 0, B: 1 });
});

test('zero-credit attendance counts once and absences do not count', () => {
  const { stats } = summary([game, { ...game, id: 'two', points: [] }, { ...game, id: 'three', attendance: [], points: [] }]);
  assert.deepEqual(stats.map(p => [p.playerId, p.gamesPlayed, p.pointsPerGame]), [['p1',2,0.5], ['p2',2,0]]);
});

test('same names stay separate in both leaderboards and filters select the correct side', () => {
  const match = { ...game, points: [goal, { ...goal, teamIdentifier: 'B', teamId: 'b', scorer: blue }] };
  assert.equal(summary([match]).performances.length, 2);
  assert.deepEqual(summary([match], 'r').stats.map(p => p.playerId), ['p1']);
  assert.deepEqual(summary([match], null, 'r').stats.map(p => p.playerId), ['p2']);
  assert.equal(summary([match], 'b', 'b').stats.length, 0);
});

test('unknown attendance is flagged, unresolved names never get guessed', () => {
  const old = { ...game, attendanceRecorded: false, attendance: [], points: [
    goal, { ...goal, scorer: null, scorerName: 'Sam', assisterName: 'Unassisted' },
  ] };
  const result = summary([old]);
  assert.equal(result.unresolved, 1);
  assert.equal(result.stats[0].goals, 1);
  assert.equal(result.stats[0].estimated, true);
});

test('career identity survives name changes and assists count once per game', () => {
  const result = summary([{ ...game, points: [goal, { ...goal, scorer: blue, assister: red }] },
    { ...game, id: 'two', points: [{ ...goal, scorer: { ...red, name: 'Samuel' } }] }]);
  const row = result.stats.find(p => p.playerId === red.id);
  assert.deepEqual([row.goals, row.assists, row.gamesPlayed], [2,1,2]);
  assert.equal(result.performances[0].singleGameValue, 2);
});

const team = { id: 'r', players: [{ athleteId: 'p1', name: 'Sam' }] };
test('roster determines names and team, stale and ambiguous selections fail', () => {
  assert.equal(pointCredits({ scorerId: 'p1', scorerName: 'Other' }, team).scorerName, 'Sam');
  assert.equal(pointCredits({ scorerId: 'p2' }, team), null);
  assert.equal(pointCredits({ scorerName: 'Sam' }, { ...team, players: [...team.players, ...team.players] }), null);
  assert.equal(pointCredits({ scorerId: 'p1' }, null), null);
});
test('editing notes keeps historical names, changing teams clears them', () => {
  const old = { teamIdentifier: 'A', scorerName: 'Former', scorerId: null, assisterId: null, assisterName: null };
  assert.equal(pointCredits({ notes: 'review' }, team, old).scorerName, 'Former');
  assert.equal(pointCredits({ teamIdentifier: 'B' }, null, old).scorerName, null);
});
test('invalid timestamps and sides fail before persistence', () => {
  for (const timestamp of [-1, Infinity, '12abc', null]) {
    assert.equal(pointInput.safeParse({ timestamp, teamIdentifier: 'A' }).success, false);
  }
  assert.equal(pointInput.safeParse({ timestamp: 0, teamIdentifier: 'C' }).success, false);
});

import { isTracking } from '../lib/points.ts';
test('only recent scoring activity indicates tracking, with a strict 15-minute cutoff', () => {
  assert.equal(isTracking(null, 1), false);
  assert.equal(isTracking(new Date(0), 899999), true);
  assert.equal(isTracking(new Date(0), 900000), false);
  assert.equal(isTracking(new Date(0), 86400000), false);
});

test('a delayed edit response cannot overwrite a newer correction', () => {
  const corrected = { ...goal, version: 3, teamIdentifier: 'B' };
  assert.deepEqual(applyPoint([corrected], { ...goal, version: 2 }), [corrected]);
});

test('a viewer ticket cannot be changed into a contributor ticket or reused for another game', async () => {
  const { default: room } = await import('../lib/room.js');
  const old = process.env.NEXTAUTH_SECRET;
  try {
    process.env.NEXTAUTH_SECRET = 'temporary-test-only';
    const ticket = room.roomTicket('one', false);
    assert.equal(room.validTicket(ticket), true);
    assert.equal(room.validTicket({ ...ticket, sessionId: 'two' }), false);
    assert.equal(room.validTicket({ ...ticket, contributor: true }), false);
    assert.equal(room.validTicket({ ...ticket, expires: 0 }), false);
    assert.equal(room.validTicket('one'), false);
  } finally {
    if (old === undefined) delete process.env.NEXTAUTH_SECRET;
    else process.env.NEXTAUTH_SECRET = old;
  }
});
