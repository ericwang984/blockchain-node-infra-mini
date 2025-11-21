const rateLimit = require('express-rate-limit');
const { RedisStore } = require('rate-limit-redis');
const { getRedisClient } = require('../utils/redis');
const logger = require('../utils/logger');

// Cache for rate limiters by configuration
const rateLimiters = new Map();

const createRateLimiter = (windowMs, max, keyPrefix) => {
  let store;

  try {
    const redisClient = getRedisClient();
    if (redisClient && redisClient.isReady) {
      store = new RedisStore({
        sendCommand: (...args) => redisClient.sendCommand(args),
        prefix: keyPrefix,
      });
      logger.info('Rate limiter using Redis store');
    } else {
      logger.warn('Redis not available, using memory store for rate limiting');
      store = undefined;
    }
  } catch (error) {
    logger.warn('Redis not available, using memory store for rate limiting:', error.message);
    store = undefined;
  }

  return rateLimit({
    store,
    windowMs,
    max,
    message: {
      error: 'Rate limit exceeded',
      message: `Too many requests. Maximum ${max} requests per ${windowMs / 1000} seconds.`,
      retryAfter: Math.ceil(windowMs / 1000)
    },
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => {
      // Each user gets their own rate limit bucket
      return req.user ? `${req.user.id}` : req.ip;
    },
    handler: (req, res) => {
      logger.warn('Rate limit exceeded', {
        userId: req.user?.id,
        tier: req.user?.tier,
        ip: req.ip,
        userAgent: req.headers['user-agent'],
        path: req.path
      });

      res.status(429).json({
        error: 'Rate limit exceeded',
        message: `Too many requests. Maximum ${max} requests per ${windowMs / 1000} seconds.`,
        retryAfter: Math.ceil(windowMs / 1000)
      });
    }
  });
};

// Window for rate limiting
const windowMs = parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 60000;

// Tier configurations
const tierLimits = {
  premium: 1000,
  standard: 300,
  free: 60
};

// Pre-create one rate limiter per tier configuration
// Each limiter will track users individually, but with tier-specific limits
Object.entries(tierLimits).forEach(([tier, maxRequests]) => {
  const limiter = createRateLimiter(
    windowMs,
    maxRequests,
    `ratelimit:${tier}:`
  );
  rateLimiters.set(tier, limiter);
});

const rateLimitMiddleware = (req, res, next) => {
  const user = req.user;

  if (!user) {
    return res.status(401).json({
      error: 'Authentication required for rate limiting'
    });
  }

  // Determine the user's tier and get their max requests
  const tier = user.tier || 'free';
  let maxRequests = tierLimits[tier] || tierLimits.free;

  // Override with custom rate limit if specified
  if (user.rateLimit) {
    maxRequests = user.rateLimit;
  }

  // Get or create the appropriate rate limiter
  const limiterKey = `${tier}-${maxRequests}`;
  let limiter = rateLimiters.get(limiterKey);

  if (!limiter) {
    // Create a new limiter for this specific configuration
    limiter = createRateLimiter(
      windowMs,
      maxRequests,
      `ratelimit:${limiterKey}:`
    );
    rateLimiters.set(limiterKey, limiter);
    logger.info(`Created new rate limiter for configuration: ${limiterKey}`);
  }

  try {
    limiter(req, res, next);
  } catch (error) {
    logger.error('Rate limiter error:', error);
    // Allow the request to proceed if rate limiting fails
    next();
  }
};

// IP-based rate limiter for unauthenticated requests
const ipRateLimiter = createRateLimiter(
  15 * 60 * 1000,
  100,
  'ratelimit:ip:'
);

module.exports = {
  rateLimitMiddleware,
  createRateLimiter,
  ipRateLimiter
};