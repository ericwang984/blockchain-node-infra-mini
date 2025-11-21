const express = require('express');
const axios = require('axios');
const { body, validationResult } = require('express-validator');
const { recordBlockchainRequest } = require('../middleware/metrics');
const logger = require('../utils/logger');
const NodeBalancer = require('../utils/nodeBalancer');

const router = express.Router();

const nodeBalancer = new NodeBalancer([
  process.env.ETHEREUM_NODE_1 || 'http://localhost:8545',
  process.env.ETHEREUM_NODE_2 || 'http://localhost:8555'
]);

const validateJsonRpc = [
  body('jsonrpc').equals('2.0').withMessage('jsonrpc must be "2.0"'),
  body('method').notEmpty().withMessage('method is required'),
  body('id').optional().isNumeric().withMessage('id must be numeric'),
];

const sanitizeRequest = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      error: 'Invalid JSON-RPC request',
      details: errors.array()
    });
  }

  const restrictedMethods = [
    'admin_*',
    'debug_*',
    'personal_*',
    'txpool_*',
    'miner_*'
  ];

  const method = req.body.method;
  const isRestricted = restrictedMethods.some(restricted => {
    if (restricted.endsWith('*')) {
      return method.startsWith(restricted.slice(0, -1));
    }
    return method === restricted;
  });

  if (isRestricted && req.user.tier !== 'admin') {
    return res.status(403).json({
      error: 'Method not allowed',
      message: `Method ${method} is not available for your tier`
    });
  }

  next();
};

router.post('/', validateJsonRpc, sanitizeRequest, async (req, res) => {
  const startTime = Date.now();
  let selectedNode;

  try {
    selectedNode = nodeBalancer.getHealthyNode();
    if (!selectedNode) {
      return res.status(503).json({
        error: 'Service unavailable',
        message: 'No healthy blockchain nodes available'
      });
    }

    logger.info('Forwarding request to blockchain node', {
      method: req.body.method,
      node: selectedNode,
      userId: req.user.id,
      userTier: req.user.tier
    });

    const response = await axios.post(selectedNode, req.body, {
      headers: {
        'Content-Type': 'application/json',
      },
      timeout: 30000,
      validateStatus: () => true
    });

    const duration = Date.now() - startTime;
    recordBlockchainRequest(selectedNode, req.body.method, 'success', duration);

    nodeBalancer.recordSuccess(selectedNode);

    res.status(response.status).json(response.data);

  } catch (error) {
    const duration = Date.now() - startTime;
    const status = 'error';

    recordBlockchainRequest(selectedNode, req.body.method, status, duration);

    if (selectedNode) {
      nodeBalancer.recordFailure(selectedNode);
    }

    logger.error('Blockchain request failed', {
      error: error.message,
      method: req.body.method,
      node: selectedNode,
      userId: req.user.id,
      duration
    });

    if (error.code === 'ECONNREFUSED') {
      return res.status(503).json({
        error: 'Service unavailable',
        message: 'Unable to connect to blockchain node'
      });
    }

    if (error.code === 'ETIMEDOUT') {
      return res.status(504).json({
        error: 'Gateway timeout',
        message: 'Request to blockchain node timed out'
      });
    }

    res.status(500).json({
      error: 'Internal server error',
      message: 'Failed to process blockchain request'
    });
  }
});

router.get('/nodes/status', async (req, res) => {
  try {
    const status = await nodeBalancer.getNodesStatus();
    res.json({
      nodes: status,
      totalNodes: status.length,
      healthyNodes: status.filter(n => n.healthy).length
    });
  } catch (error) {
    logger.error('Error fetching node status:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: 'Failed to fetch node status'
    });
  }
});

router.get('/methods/allowed', (req, res) => {
  const allowedMethods = [
    'eth_blockNumber',
    'eth_call',
    'eth_chainId',
    'eth_estimateGas',
    'eth_feeHistory',
    'eth_gasPrice',
    'eth_getBalance',
    'eth_getBlockByHash',
    'eth_getBlockByNumber',
    'eth_getBlockTransactionCountByHash',
    'eth_getBlockTransactionCountByNumber',
    'eth_getCode',
    'eth_getFilterChanges',
    'eth_getFilterLogs',
    'eth_getLogs',
    'eth_getStorageAt',
    'eth_getTransactionByBlockHashAndIndex',
    'eth_getTransactionByBlockNumberAndIndex',
    'eth_getTransactionByHash',
    'eth_getTransactionCount',
    'eth_getTransactionReceipt',
    'eth_getUncleByBlockHashAndIndex',
    'eth_getUncleByBlockNumberAndIndex',
    'eth_getUncleCountByBlockHash',
    'eth_getUncleCountByBlockNumber',
    'eth_mining',
    'eth_newBlockFilter',
    'eth_newFilter',
    'eth_newPendingTransactionFilter',
    'eth_protocolVersion',
    'eth_sendRawTransaction',
    'eth_sign',
    'eth_signTransaction',
    'eth_submitHashrate',
    'eth_submitWork',
    'eth_syncing',
    'net_listening',
    'net_peerCount',
    'net_version',
    'web3_clientVersion',
    'web3_sha3'
  ];

  const userTierMethods = {
    free: allowedMethods.filter(m => !m.includes('eth_sendRawTransaction')),
    standard: allowedMethods,
    premium: allowedMethods,
    admin: [...allowedMethods, 'admin_*', 'debug_*', 'personal_*', 'txpool_*', 'miner_*']
  };

  res.json({
    tier: req.user.tier,
    allowedMethods: userTierMethods[req.user.tier] || userTierMethods.free
  });
});

module.exports = router;