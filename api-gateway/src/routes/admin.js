const express = require('express');
const { getMetrics } = require('../middleware/metrics');
const logger = require('../utils/logger');
const NodeBalancer = require('../utils/nodeBalancer');

const router = express.Router();

const nodeBalancer = new NodeBalancer([
  process.env.ETHEREUM_NODE_1 || 'http://localhost:8545',
  process.env.ETHEREUM_NODE_2 || 'http://localhost:8555'
]);

router.get('/metrics', getMetrics);

router.get('/status', (req, res) => {
  res.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    memory: process.memoryUsage(),
    version: process.env.npm_package_version || '1.0.0',
    environment: process.env.NODE_ENV || 'development'
  });
});

router.get('/nodes', async (req, res) => {
  try {
    const status = await nodeBalancer.getNodesStatus();
    res.json({
      nodes: status,
      summary: {
        total: status.length,
        healthy: status.filter(n => n.healthy).length,
        unhealthy: status.filter(n => !n.healthy).length
      }
    });
  } catch (error) {
    logger.error('Error fetching node status:', error);
    res.status(500).json({
      error: 'Failed to fetch node status',
      message: error.message
    });
  }
});

router.get('/health/detailed', async (req, res) => {
  try {
    const nodeStatus = await nodeBalancer.getNodesStatus();
    const memoryUsage = process.memoryUsage();
    const cpuUsage = process.cpuUsage();

    const healthCheck = {
      status: 'healthy',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      system: {
        memory: {
          rss: `${Math.round(memoryUsage.rss / 1024 / 1024)} MB`,
          heapTotal: `${Math.round(memoryUsage.heapTotal / 1024 / 1024)} MB`,
          heapUsed: `${Math.round(memoryUsage.heapUsed / 1024 / 1024)} MB`,
          external: `${Math.round(memoryUsage.external / 1024 / 1024)} MB`
        },
        cpu: {
          user: cpuUsage.user,
          system: cpuUsage.system
        }
      },
      blockchain: {
        nodes: nodeStatus,
        summary: {
          total: nodeStatus.length,
          healthy: nodeStatus.filter(n => n.healthy).length,
          unhealthy: nodeStatus.filter(n => !n.healthy).length
        }
      }
    };

    const unhealthyNodes = nodeStatus.filter(n => !n.healthy);
    if (unhealthyNodes.length > 0) {
      healthCheck.status = 'degraded';
    }

    if (nodeStatus.length === 0 || nodeStatus.filter(n => n.healthy).length === 0) {
      healthCheck.status = 'unhealthy';
    }

    const statusCode = healthCheck.status === 'healthy' ? 200 :
                      healthCheck.status === 'degraded' ? 200 : 503;

    res.status(statusCode).json(healthCheck);

  } catch (error) {
    logger.error('Health check failed:', error);
    res.status(503).json({
      status: 'unhealthy',
      timestamp: new Date().toISOString(),
      error: 'Health check failed',
      message: error.message
    });
  }
});

router.post('/nodes/reset', async (req, res) => {
  try {
    nodeBalancer.resetHealthStatus();
    logger.info('Node health status reset by admin');
    res.json({
      message: 'Node health status reset successfully',
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    logger.error('Error resetting node status:', error);
    res.status(500).json({
      error: 'Failed to reset node status',
      message: error.message
    });
  }
});

router.get('/logs', (req, res) => {
  const { lines = 100, level } = req.query;

  res.json({
    message: 'Log endpoint - integrate with your logging solution',
    parameters: {
      lines,
      level
    },
    note: 'This is a placeholder. Integrate with Winston transports or external logging service'
  });
});

module.exports = router;