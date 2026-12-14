const { createHmac, timingSafeEqual } = require('node:crypto');

function signature(sessionId, contributor, expires) {
  return createHmac('sha256', process.env.NEXTAUTH_SECRET)
    .update(JSON.stringify(['film-room', sessionId, contributor, expires])).digest('hex');
}

// Only the authorized game endpoint can grant playback control. A shared link
// receives a read-only ticket. Reconnecting fetches a fresh ticket.
function roomTicket(sessionId, contributor) {
  const expires = Date.now() + 10 * 60_000;
  return { sessionId, contributor, expires, mac: signature(sessionId, contributor, expires) };
}

function validTicket(ticket) {
  if (!ticket || typeof ticket.sessionId !== 'string' || typeof ticket.contributor !== 'boolean' ||
      !Number.isFinite(ticket.expires) || ticket.expires <= Date.now() ||
      typeof ticket.mac !== 'string' || !/^[a-f0-9]{64}$/.test(ticket.mac)) return false;
  return timingSafeEqual(Buffer.from(ticket.mac), Buffer.from(signature(ticket.sessionId, ticket.contributor, ticket.expires)));
}

module.exports = { roomTicket, validTicket };
