const axios = require('axios');
const logger = require('./logger');

class NodeBalancer {
  constructor(nodes) {
    this.nodes = nodes.map((url, index) => ({
      id: `node-${index + 1}`,
      url,
      healthy: true,
      lastCheck: new Date(),
      consecutiveFailures: 0,
      totalRequests: 0,
      successfulRequests: 0,
      averageResponseTime: 0,
      responseTimes: []
    }));
    this.currentIndex = 0;
  }

  getHealthyNode() {
    const healthyNodes = this.nodes.filter(node => node.healthy);

    if (healthyNodes.length === 0) {
      logger.warn('No healthy nodes available');
      return null;
    }

    const selectedNode = this.selectNodeByStrategy(healthyNodes);
    selectedNode.totalRequests++;

    return selectedNode.url;
  }

  selectNodeByStrategy(healthyNodes) {
    const strategy = process.env.LOAD_BALANCING_STRATEGY || 'round-robin';

    switch (strategy) {
      case 'least-connections':
        return healthyNodes.reduce((prev, current) =>
          prev.totalRequests < current.totalRequests ? prev : current
        );

      case 'fastest-response':
        return healthyNodes.reduce((prev, current) =>
          prev.averageResponseTime < current.averageResponseTime ? prev : current
        );

      case 'round-robin':
      default:
        const node = healthyNodes[this.currentIndex % healthyNodes.length];
        this.currentIndex++;
        return node;
    }
  }

  recordSuccess(nodeUrl) {
    const node = this.nodes.find(n => n.url === nodeUrl);
    if (!node) return;

    node.consecutiveFailures = 0;
    node.successfulRequests++;
    node.healthy = true;
    node.lastCheck = new Date();
  }

  recordFailure(nodeUrl) {
    const node = this.nodes.find(n => n.url === nodeUrl);
    if (!node) return;

    node.consecutiveFailures++;
    node.lastCheck = new Date();

    const maxFailures = parseInt(process.env.MAX_CONSECUTIVE_FAILURES) || 3;
    if (node.consecutiveFailures >= maxFailures) {
      node.healthy = false;
      logger.warn(`Node marked as unhealthy`, {
        nodeId: node.id,
        nodeUrl: node.url,
        consecutiveFailures: node.consecutiveFailures
      });
    }
  }

  recordResponseTime(nodeUrl, responseTime) {
    const node = this.nodes.find(n => n.url === nodeUrl);
    if (!node) return;

    node.responseTimes.push(responseTime);

    const maxSamples = 100;
    if (node.responseTimes.length > maxSamples) {
      node.responseTimes.shift();
    }

    node.averageResponseTime = node.responseTimes.reduce((a, b) => a + b, 0) / node.responseTimes.length;
  }

  async checkNodeHealth(node) {
    try {
      const startTime = Date.now();

      const response = await axios.post(node.url, {
        jsonrpc: '2.0',
        method: 'eth_blockNumber',
        params: [],
        id: 1
      }, {
        headers: { 'Content-Type': 'application/json' },
        timeout: 5000
      });

      const responseTime = Date.now() - startTime;

      if (response.status === 200 && response.data && response.data.result) {
        node.healthy = true;
        node.consecutiveFailures = 0;
        this.recordResponseTime(node.url, responseTime);

        logger.debug(`Node health check passed`, {
          nodeId: node.id,
          nodeUrl: node.url,
          responseTime,
          blockNumber: response.data.result
        });

        return true;
      } else {
        throw new Error('Invalid response format');
      }

    } catch (error) {
      node.consecutiveFailures++;
      node.lastCheck = new Date();

      const maxFailures = parseInt(process.env.MAX_CONSECUTIVE_FAILURES) || 3;
      if (node.consecutiveFailures >= maxFailures) {
        node.healthy = false;
      }

      logger.warn(`Node health check failed`, {
        nodeId: node.id,
        nodeUrl: node.url,
        error: error.message,
        consecutiveFailures: node.consecutiveFailures
      });

      return false;
    }
  }

  async healthCheck() {
    const healthCheckPromises = this.nodes.map(node => this.checkNodeHealth(node));
    const results = await Promise.allSettled(healthCheckPromises);

    const healthyCount = this.nodes.filter(node => node.healthy).length;
    const totalCount = this.nodes.length;

    logger.info(`Health check completed`, {
      healthy: healthyCount,
      total: totalCount,
      unhealthy: totalCount - healthyCount
    });

    return {
      healthy: healthyCount,
      total: totalCount,
      nodes: this.nodes
    };
  }

  async getNodesStatus() {
    const statusPromises = this.nodes.map(async (node) => {
      try {
        const startTime = Date.now();

        const response = await axios.post(node.url, {
          jsonrpc: '2.0',
          method: 'eth_blockNumber',
          params: [],
          id: 1
        }, {
          headers: { 'Content-Type': 'application/json' },
          timeout: 3000
        });

        const responseTime = Date.now() - startTime;

        return {
          id: node.id,
          url: node.url,
          healthy: node.healthy,
          lastCheck: node.lastCheck,
          consecutiveFailures: node.consecutiveFailures,
          totalRequests: node.totalRequests,
          successfulRequests: node.totalRequests > 0 ?
            ((node.successfulRequests / node.totalRequests) * 100).toFixed(2) + '%' : '0%',
          averageResponseTime: Math.round(node.averageResponseTime),
          currentBlockNumber: response.data?.result || 'N/A'
        };
      } catch (error) {
        return {
          id: node.id,
          url: node.url,
          healthy: false,
          lastCheck: node.lastCheck,
          consecutiveFailures: node.consecutiveFailures,
          totalRequests: node.totalRequests,
          successfulRequests: node.totalRequests > 0 ?
            ((node.successfulRequests / node.totalRequests) * 100).toFixed(2) + '%' : '0%',
          averageResponseTime: Math.round(node.averageResponseTime),
          error: error.message
        };
      }
    });

    return await Promise.all(statusPromises);
  }

  resetHealthStatus() {
    this.nodes.forEach(node => {
      node.healthy = true;
      node.consecutiveFailures = 0;
      node.lastCheck = new Date();
    });

    logger.info('All nodes health status reset');
  }
}

module.exports = NodeBalancer;