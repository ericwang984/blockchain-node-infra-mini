const jwt = require('jsonwebtoken');
const logger = require('../utils/logger');

const API_KEYS = {
  'test-api-key-123': {
    name: 'Test Client',
    tier: 'free',
    requestsPerMinute: 60
  },
  'premium-api-key-456': {
    name: 'Premium Client',
    tier: 'premium',
    requestsPerMinute: 1000
  }
};

const authMiddleware = (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    const apiKey = req.headers['x-api-key'];

    if (!authHeader && !apiKey) {
      return res.status(401).json({
        error: 'Authentication required',
        message: 'Please provide either Authorization header or X-API-Key'
      });
    }

    if (apiKey) {
      const keyData = API_KEYS[apiKey];
      if (!keyData) {
        return res.status(401).json({
          error: 'Invalid API key',
          message: 'The provided API key is not valid'
        });
      }

      req.user = {
        id: apiKey,
        name: keyData.name,
        tier: keyData.tier,
        rateLimit: keyData.requestsPerMinute,
        authType: 'api_key'
      };

      logger.info('API key authentication successful', {
        client: keyData.name,
        tier: keyData.tier,
        ip: req.ip
      });

      return next();
    }

    if (authHeader) {
      const token = authHeader.split(' ')[1];
      if (!token) {
        return res.status(401).json({
          error: 'Invalid token format',
          message: 'Authorization header should be "Bearer <token>"'
        });
      }

      try {
        const decoded = jwt.verify(token, process.env.API_KEY_SECRET || 'default-secret');
        req.user = {
          id: decoded.id,
          name: decoded.name,
          tier: decoded.tier,
          authType: 'jwt'
        };

        logger.info('JWT authentication successful', {
          userId: decoded.id,
          tier: decoded.tier,
          ip: req.ip
        });

        return next();
      } catch (jwtError) {
        return res.status(401).json({
          error: 'Invalid token',
          message: 'The provided JWT token is not valid'
        });
      }
    }

    return res.status(401).json({
      error: 'Authentication failed',
      message: 'Unable to authenticate request'
    });

  } catch (error) {
    logger.error('Authentication error:', error);
    return res.status(500).json({
      error: 'Authentication error',
      message: 'An error occurred during authentication'
    });
  }
};

module.exports = authMiddleware;