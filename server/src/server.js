const http = require('http');
const socketIO = require('socket.io');
const app = require('./app');
const connectDB = require('./config/db');
const logger = require('./config/logger');

// Connect to Database
connectDB();

// Create HTTP server
const server = http.createServer(app);

// Initialize Socket.io
const io = socketIO(server, {
  cors: {
    origin: process.env.CLIENT_URL || 'http://localhost:5173',
    methods: ['GET', 'POST', 'PUT', 'DELETE'],
    credentials: true,
  },
});

// Attach io to Express application so it can be retrieved in middleware
app.set('io', io);

// Socket.io Connection Event Handlers
io.on('connection', (socket) => {
  logger.debug(`Socket connected: ${socket.id}`);

  // Business owner dashboard room
  socket.on('join_business', (businessId) => {
    if (businessId) {
      socket.join(`business:${businessId}`);
      logger.debug(`Socket ${socket.id} joined room business:${businessId}`);
    }
  });

  // Public customer queue room
  socket.on('join_queue', (queueId) => {
    if (queueId) {
      socket.join(`queue:${queueId}`);
      logger.debug(`Socket ${socket.id} joined room queue:${queueId}`);
    }
  });

  // Direct customer entry room (for "you are next" alerts)
  socket.on('join_entry', (entryId) => {
    if (entryId) {
      socket.join(`entry:${entryId}`);
      logger.debug(`Socket ${socket.id} joined room entry:${entryId}`);
    }
  });

  socket.on('disconnect', () => {
    logger.debug(`Socket disconnected: ${socket.id}`);
  });
});

const PORT = process.env.PORT || 5000;

server.listen(PORT, () => {
  logger.info(`Server running in ${process.env.NODE_ENV || 'development'} mode on port ${PORT}`);
});
