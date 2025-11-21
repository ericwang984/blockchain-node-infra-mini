const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const rateLimit = require('express-rate-limit');
require('dotenv').config();

const logger = require('./utils/logger');
const { connectRedis } = require('./utils/redis');
const authMiddleware = require('./middleware/auth');
const { rateLimitMiddleware } = require('./middleware/rateLimit');
let metricsMiddleware;
try {
  metricsMiddleware = require('./middleware/metrics');
} catch (error) {
  logger.error('Failed to load metrics middleware:', error);
  metricsMiddleware = (req, res, next) => next(); // Fallback
}
const errorHandler = require('./middleware/errorHandler');
const blockchainRoutes = require('./routes/blockchain');
const adminRoutes = require('./routes/admin');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(helmet());
app.use(compression());
app.use(cors({
  origin: process.env.ALLOWED_ORIGINS?.split(',') || ['http://localhost:3000'],
  credentials: true
}));

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Temporarily use a simple middleware instead of metrics
app.use((req, res, next) => next());

const baseLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 1000,
  message: 'Too many requests from this IP, please try again later.',
  standardHeaders: true,
  legacyHeaders: false,
});

app.use(baseLimiter);

app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    version: process.env.npm_package_version || '1.0.0'
  });
});

app.use('/api/admin', adminRoutes);
app.use('/api', authMiddleware, rateLimitMiddleware, blockchainRoutes);
// Also handle root route for when Nginx strips /api prefix
app.use('/', authMiddleware, rateLimitMiddleware, blockchainRoutes);

app.use(errorHandler);

app.use('*', (req, res) => {
  res.status(404).json({
    error: 'Route not found',
    path: req.originalUrl
  });
});

const startServer = async () => {
  try {
    // Initialize Redis connection
    await connectRedis();
    logger.info('Redis connected successfully');

    const server = app.listen(PORT, () => {
      logger.info(`API Gateway server started on port ${PORT}`);
      logger.info(`Environment: ${process.env.NODE_ENV || 'development'}`);
    });

    const gracefulShutdown = (signal) => {
      logger.info(`Received ${signal}, shutting down gracefully...`);
      server.close(() => {
        logger.info('Server closed successfully');
        process.exit(0);
      });
    };

    process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
    process.on('SIGINT', () => gracefulShutdown('SIGINT'));

  } catch (error) {
    logger.error('Failed to start server:', error);
    process.exit(1);
  }
};

startServer();

module.exports = app;