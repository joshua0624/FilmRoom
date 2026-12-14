import { SessionViewer } from './SessionViewer';

export function SharedSessionViewer({ shareToken, userId }: { shareToken: string; userId?: string }) {
  return <SessionViewer shareToken={shareToken} userId={userId || ''} />;
}
