const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const { errorHandler } = require('./middleware/error');
const { apiLimiter } = require('./middleware/rateLimiter');

// Load env variables
dotenv.config();

const app = express();

// Standard middlewares
app.use(cors({
  origin: process.env.CLIENT_URL || 'http://localhost:5173',
  credentials: true,
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Inject Socket.io instance into requests dynamically
app.use((req, res, next) => {
  req.io = req.app.get('io');
  next();
});

// Apply general API rate limiting
app.use('/api', apiLimiter);

// Routes
app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/queues', require('./routes/queueRoutes'));
app.use('/api/customers', require('./routes/customerRoutes'));
app.use('/api/analytics', require('./routes/analyticsRoutes'));

// Root endpoint for health check
app.get('/health', (req, res) => {
  res.status(200).json({ success: true, message: 'QueueCraft Server is running smoothly' });
});

// Centralized error handler
app.use(errorHandler);

module.exports = app;
