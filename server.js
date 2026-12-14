const { validTicket } = require('./lib/room');
const { createServer } = require('http');
const { parse } = require('url');
const next = require('next');
const { Server } = require('socket.io');

const dev = process.env.NODE_ENV !== 'production';
const hostname = 'localhost';
const port = process.env.PORT || 3000;

const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();

app.prepare().then(() => {
  const httpServer = createServer(async (req, res) => {
    try {
      const parsedUrl = parse(req.url, true);
      await handle(req, res, parsedUrl);
    } catch (err) {
      console.error('Error occurred handling', req.url, err);
      res.statusCode = 500;
      res.end('internal server error');
    }
  });

  // Initialize Socket.io
  const io = new Server(httpServer, {
    cors: {
      origin: dev ? `http://${hostname}:${port}` : false,
      methods: ['GET', 'POST'],
    },
  });

  // Export socket instance for API routes
  if (typeof global.io === 'undefined') {
    global.io = io;
  }

  // Socket.io connection handling
  io.on('connection', (socket) => {
    console.log('Client connected:', socket.id);

    socket.on('join-session', ticket => {
      if (!validTicket(ticket)) return;
      socket.join('session-' + ticket.sessionId);
      if (ticket.contributor) socket.join('controllers-' + ticket.sessionId);
    });
    socket.on('leave-session', id => {
      socket.leave('session-' + id);
      socket.leave('controllers-' + id);
    });
    socket.on('playback-update', data => {
      if (!data || typeof data.sessionId !== 'string' || !Number.isFinite(data.time) ||
          typeof data.playing !== 'boolean' || !socket.rooms.has('controllers-' + data.sessionId)) return;
      socket.to('session-' + data.sessionId).emit('playback-sync', { time: data.time, playing: data.playing });
    });
    // Only HTTP handlers broadcast persistent changes after successful writes.
    socket.on('disconnect', () => {
      console.log('Client disconnected:', socket.id);
    });
  });

  httpServer
    .once('error', (err) => {
      console.error(err);
      process.exit(1);
    })
    .listen(port, process.env.FILMROOM_BIND_HOST, () => {
      console.log(`> Ready on http://${hostname}:${port}`);
    });
});

