const promClient = require('prom-client');
const logger = require('../utils/logger');

const register = new promClient.Registry();

promClient.collectDefaultMetrics({ register });

const httpRequestDurationMicroseconds = new promClient.Histogram({
  name: 'http_request_duration_ms',
  help: 'Duration of HTTP requests in ms',
  labelNames: ['method', 'route', 'status_code', 'user_tier'],
  buckets: [1, 3, 5, 7, 10, 15, 20, 30, 50, 75, 100, 200, 500, 1000]
});

const httpRequestTotal = new promClient.Counter({
  name: 'http_requests_total',
  help: 'Total number of HTTP requests',
  labelNames: ['method', 'route', 'status_code', 'user_tier']
});

const blockchainRequestDuration = new promClient.Histogram({
  name: 'blockchain_request_duration_ms',
  help: 'Duration of blockchain requests in ms',
  labelNames: ['node', 'method', 'status'],
  buckets: [50, 100, 200, 500, 1000, 2000, 5000, 10000]
});

const blockchainRequestTotal = new promClient.Counter({
  name: 'blockchain_requests_total',
  help: 'Total number of blockchain requests',
  labelNames: ['node', 'method', 'status']
});

const activeConnections = new promClient.Gauge({
  name: 'active_connections',
  help: 'Number of active connections'
});

const rateLimitHits = new promClient.Counter({
  name: 'rate_limit_hits_total',
  help: 'Total number of rate limit hits',
  labelNames: ['user_id', 'user_tier']
});

register.registerMetric(httpRequestDurationMicroseconds);
register.registerMetric(httpRequestTotal);
register.registerMetric(blockchainRequestDuration);
register.registerMetric(blockchainRequestTotal);
register.registerMetric(activeConnections);
register.registerMetric(rateLimitHits);

const metricsMiddleware = (req, res, next) => {
  const start = Date.now();

  activeConnections.inc();

  res.on('finish', () => {
    const duration = Date.now() - start;
    const route = req.route ? req.route.path : req.path;
    const userTier = req.user?.tier || 'anonymous';

    httpRequestDurationMicroseconds
      .labels(req.method, route, res.statusCode.toString(), userTier)
      .observe(duration);

    httpRequestTotal
      .labels(req.method, route, res.statusCode.toString(), userTier)
      .inc();

    logger.info('HTTP Request completed', {
      method: req.method,
      route,
      statusCode: res.statusCode,
      duration,
      userTier,
      ip: req.ip
    });
  });

  res.on('close', () => {
    activeConnections.dec();
  });

  next();
};

const getMetrics = async (req, res) => {
  try {
    res.set('Content-Type', register.contentType);
    res.end(await register.metrics());
  } catch (error) {
    logger.error('Error generating metrics:', error);
    res.status(500).end();
  }
};

const recordBlockchainRequest = (node, method, status, duration) => {
  blockchainRequestDuration.labels(node, method, status).observe(duration);
  blockchainRequestTotal.labels(node, method, status).inc();
};

const recordRateLimitHit = (userId, userTier) => {
  rateLimitHits.labels(userId, userTier).inc();
};

module.exports = {
  metricsMiddleware,
  getMetrics,
  recordBlockchainRequest,
  recordRateLimitHit,
  register
};