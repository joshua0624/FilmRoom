'use client';

import { useState } from 'react';

interface AddPlayerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  teamId: string;
}

export const AddPlayerModal = ({ isOpen, onClose, onSuccess, teamId }: AddPlayerModalProps) => {
  const [matches, setMatches] = useState<{ id: string; teams: string }[]>([]);
  const [choice, setChoice] = useState('');
  const [name, setName] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);

    try {
      const response = await fetch(`/api/teams/${teamId}/players`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ name, athleteId: choice === 'new' ? null : choice || undefined }),
      });

      if (!response.ok) {
        const data = await response.json();
        if (data.matches) { setMatches(data.matches); return; }
        throw new Error(data.error || 'Failed to add player');
      }

      setMatches([]); setChoice(''); setName('');
      onSuccess();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred');
    } finally {
      setIsLoading(false);
    }
  };

  const handleClose = () => {
    setMatches([]); setChoice(''); setName('');
    setError(null);
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50">
      <div className="bg-white text-gray-900 rounded-lg shadow-xl w-full max-w-md p-6">
        <h2 className="text-2xl font-bold text-gray-900 mb-4">Add Player</h2>
        
        <form onSubmit={handleSubmit}>
          <div className="mb-6">
            <label htmlFor="name" className="block text-sm font-medium text-gray-700 mb-2">
              Player Name
            </label>
            <input
              type="text"
              id="name"
              value={name}
              onChange={(e) => { setMatches([]); setChoice(''); setName(e.target.value); }}
              required
              className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500"
              placeholder="Enter player name"
            />
          </div>

          {matches.length > 0 && <label className="block mb-4 text-gray-900">
            Is this a returning player?
            <select required value={choice} className="block w-full py-2 border rounded" onChange={e => setChoice(e.target.value)}>
              <option value="">Select previous team</option>
              {matches.map(m => <option key={m.id} value={m.id}>{m.teams}</option>)}
              <option value="new">Different person with the same name</option>
            </select>
          </label>}
          {error && (
            <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-md text-red-700 text-sm">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={handleClose}
              className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isLoading}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isLoading ? 'Adding...' : 'Add Player'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};





