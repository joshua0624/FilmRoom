import { z } from 'zod';

const field = z.string().trim().max(100).nullable().optional();
export const pointInput = z.object({
  timestamp: z.number().finite().min(0).max(99999999.99),
  teamIdentifier: z.enum(['A', 'B']),
  scorerId: field,
  assisterId: field,
  scorerName: field,
  assisterName: field,
  notes: z.string().trim().max(5000).nullable().optional(),
  confirmDuplicateId: field,
});

type Roster = { athleteId: string; name: string }[];
type Existing = {
  teamIdentifier: string;
  scorerId: string | null; assisterId: string | null;
  scorerName: string | null; assisterName: string | null;
};

export function pointCredits(
  body: Partial<z.infer<typeof pointInput>>,
  team: { id: string; players: Roster } | null,
  previous?: Existing,
) {
  const sameSide = previous && (!body.teamIdentifier || body.teamIdentifier === previous.teamIdentifier);
  function resolve(role: 'scorer' | 'assister') {
    const id = body[`${role}Id`];
    const name = body[`${role}Name`];
    const oldId = previous?.[`${role}Id`] ?? null;
    const oldName = previous?.[`${role}Name`] ?? null;
    // Preserve historical credits on unrelated edits, including players who left the team.
    if (sameSide && (id === undefined || id === oldId) && (name === undefined || name === oldName)) {
      return { id: oldId, name: oldName };
    }
    if (!id && !name) return { id: null, name: null };
    const matches = team?.players.filter(p => id ? p.athleteId === id : p.name === name) ?? [];
    if (matches.length !== 1) return null;
    return { id: matches[0].athleteId, name: matches[0].name };
  }
  const scorer = resolve('scorer');
  const assister = resolve('assister');
  if (!scorer || !assister) return null;
  return {
    teamId: team?.id ?? null,
    scorerId: scorer.id, scorerName: scorer.name,
    assisterId: assister.id, assisterName: assister.name,
  };
}
