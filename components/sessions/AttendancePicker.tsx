export type Roster = {
  id: string;
  name: string;
  players: { id: string; name: string; athleteId: string }[];
};

export function AttendancePicker({ teams, absent, onChange }: {
  teams: Roster[];
  absent: string[];
  onChange: (ids: string[]) => void;
}) {
  const players = teams.flatMap(t => t.players);
  if (!players.length) return null;
  const count = players.filter(p => !absent.includes(p.id)).length;
  return (
    <details className="mb-4 text-gray-900">
      <summary className="cursor-pointer">Players attending ({count}/{players.length})</summary>
      {teams.map(team => (
        <fieldset key={team.id} className="my-3">
          <legend className="font-semibold">{team.name}</legend>
          {team.players.map(p => (
            <label key={p.id} className="flex items-center gap-2 py-1">
              <input type="checkbox" checked={!absent.includes(p.id)}
                onChange={() => onChange(absent.includes(p.id)
                  ? absent.filter(id => id !== p.id) : [...absent, p.id])} />
              {p.name}
            </label>
          ))}
        </fieldset>
      ))}
    </details>
  );
}
