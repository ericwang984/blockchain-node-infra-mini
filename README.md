# Mini Alchemy Blockchain Node Infrastructure

A complete blockchain infrastructure setup with Ethereum nodes, API gateway, authentication, rate limiting, and monitoring.

## Architecture Overview

```
Internet
    ↓
[Nginx Reverse Proxy]
    ↓
[Express.js API Gateway]
    ↓  (Load Balanced)
[Ethereum Node 1] [Ethereum Node 2]
    ↓                    ↓
[Prometheus] ← [Redis for Rate Limiting]
    ↓
[Grafana]
```

## Features

- **Two Ethereum Nodes** running in development mode with Docker
- **API Gateway** with authentication and rate limiting
- **Load Balancing** between multiple blockchain nodes
- **Nginx Reverse Proxy** with SSL termination
- **Redis** for distributed rate limiting
- **Prometheus** for metrics collection
- **Grafana** for visualization and monitoring
- **Health Checks** for all services
- **Comprehensive Logging** and error handling

## Quick Start

### Prerequisites

- Docker and Docker Compose installed
- Git

### Setup

1. Clone the repository:
```bash
git clone <your-repo-url>
cd blockchain-node-infra
```

2. Copy environment configuration:
```bash
cp .env.example .env
```

3. Generate SSL certificates (for development):
```bash
openssl req -x509 -nodes -days 365 -newkey rsa:2048 \
  -keyout nginx/ssl/key.pem \
  -out nginx/ssl/cert.pem \
  -subj "/C=US/ST=State/L=City/O=Organization/CN=localhost"
```

4. Start the infrastructure:
```bash
docker-compose up -d
```

5. Wait for all services to start (2-3 minutes).

### Verify Setup

Check that all services are running:
```bash
docker-compose ps
```

Test the API Gateway health:
```bash
curl http://localhost/health
```

## API Usage

### Authentication

The API gateway supports two authentication methods:

1. **API Key** (Recommended for automated systems):
```bash
curl -H "X-API-Key: test-api-key-123" \
  -H "Content-Type: application/json" \
  -X POST https://localhost/api \
  -d '{
    "jsonrpc": "2.0",
    "method": "eth_blockNumber",
    "params": [],
    "id": 1
  }'
```

2. **JWT Bearer Token**:
```bash
curl -H "Authorization: Bearer <your-jwt-token>" \
  -H "Content-Type: application/json" \
  -X POST https://localhost/api \
  -d '{
    "jsonrpc": "2.0",
    "method": "eth_blockNumber",
    "params": [],
    "id": 1
  }'
```

### Available Endpoints

- **API Gateway**: `https://localhost/api` (JSON-RPC Ethereum API)
- **Health Check**: `http://localhost/health`
- **Admin Metrics**: `https://localhost/admin/metrics`
- **Node Status**: `https://localhost/admin/nodes`
- **Allowed Methods**: `https://localhost/api/methods/allowed`

### API Tiers

- **Free**: 60 requests per minute, limited methods
- **Standard**: 300 requests per minute, full JSON-RPC
- **Premium**: 1000 requests per minute, full JSON-RPC
- **Admin**: Unlimited access to all methods

## Services

### API Gateway (Port 3000)
- Express.js application with authentication and rate limiting
- Load balancing between Ethereum nodes
- Metrics collection for Prometheus
- Health checks and monitoring

### Ethereum Nodes (Ports 8545, 8555)
- Geth clients running in development mode
- JSON-RPC API endpoints
- WebSocket support
- Connected in a private network

### Nginx (Ports 80, 443)
- SSL termination
- Reverse proxy to API Gateway
- Rate limiting and security headers
- Admin endpoints restricted to private networks

### Redis (Port 6379)
- Distributed rate limiting storage
- Session management
- Caching layer

### Prometheus (Port 9090)
- Metrics collection from all services
- Alerting rules
- Query interface for metrics

### Grafana (Port 3001)
- Default credentials: admin/admin123
- Pre-configured dashboards
- Visualization of blockchain infrastructure metrics

## Monitoring

### Grafana Dashboard

Access Grafana at `http://localhost:3001` with credentials:
- Username: `admin`
- Password: `admin123`

The dashboard includes:
- API Gateway request rates and response times
- Ethereum node health status
- Rate limiting statistics
- System metrics (CPU, memory, disk)

### Prometheus Metrics

Access Prometheus at `http://localhost:9090`

Key metrics available:
- `http_requests_total` - Total HTTP requests
- `http_request_duration_ms` - Request duration histograms
- `blockchain_requests_total` - Blockchain node requests
- `rate_limit_hits_total` - Rate limit violations
- `active_connections` - Active connections

## Configuration

### Environment Variables

Key environment variables in `.env`:

```bash
# API Gateway
NODE_ENV=production
PORT=3000
API_KEY_SECRET=your-secret-key

# Rate Limiting
RATE_LIMIT_WINDOW_MS=60000
RATE_LIMIT_MAX_REQUESTS=100

# Nodes
ETHEREUM_NODE_1=http://ethereum-node-1:8545
ETHEREUM_NODE_2=http://ethereum-node-2:8545

# Load Balancing
LOAD_BALANCING_STRATEGY=round-robin
MAX_CONSECUTIVE_FAILURES=3
```

### API Keys

Add your API keys in `api-gateway/src/middleware/auth.js`:

```javascript
const API_KEYS = {
  'your-api-key-here': {
    name: 'Your Client Name',
    tier: 'premium',
    requestsPerMinute: 1000
  }
};
```

### SSL Certificates

For development, use the provided self-signed certificates. For production, replace with proper certificates from Let's Encrypt or your CA.

## Security Features

- **API Key Authentication** with tier-based access control
- **Rate Limiting** to prevent abuse
- **SSL/TLS Encryption** for all traffic
- **Security Headers** (HSTS, XSS Protection, etc.)
- **Admin Endpoint Restrictions** to private networks
- **Request Validation** and sanitization
- **Method Restrictions** based on user tiers

## Health Checks

All services include health checks:

- API Gateway: `/health`
- Ethereum Nodes: HTTP endpoint checks
- Redis: Connection verification
- Nginx: Status endpoint
- Prometheus: Service availability
- Grafana: Service availability

## Logs

- API Gateway: Structured JSON logging
- Nginx: Access and error logs with detailed timing
- All containers: Logs accessible via `docker-compose logs`

## Development

### API Gateway Development

```bash
cd api-gateway
npm install
npm run dev
```

### Adding New Metrics

Extend the metrics middleware in `api-gateway/src/middleware/metrics.js`.

### Custom Load Balancing

Modify the `NodeBalancer` class in `api-gateway/src/utils/nodeBalancer.js`.

## Production Deployment

1. **Environment Variables**: Update all secrets and configurations
2. **SSL Certificates**: Use production-valid certificates
3. **Resource Limits**: Set appropriate memory and CPU limits
4. **Backup Strategy**: Implement database and configuration backups
5. **Monitoring**: Configure alerting rules for your needs
6. **Security**: Review and harden all configurations

## Troubleshooting

### Common Issues

1. **Nodes not starting**: Check Docker logs and port conflicts
2. **Rate limiting too strict**: Adjust environment variables
3. **SSL issues**: Verify certificate paths and permissions
4. **Memory issues**: Monitor container resource usage

### Logs

View service logs:
```bash
docker-compose logs api-gateway
docker-compose logs ethereum-node-1
docker-compose logs nginx
```

### Health Status

Check all services:
```bash
curl http://localhost/admin/health/detailed
```

## Test command

```bash
curl -k -H "X-API-Key: test-api-key-123" \
       -H "Content-Type: application/json" \
       -X POST https://localhost/api/ \
       -d '{"jsonrpc":"2.0","method":"eth_blockNumber","params":[],"id":1}'

curl -k -H "X-API-Key: test-api-key-123" \
       -H "Content-Type: application/json" \
       -X POST https://localhost/api/ \
       -d '{"jsonrpc":"2.0","method":"invalid_method","params":[],"id":1}'

curl -X POST http://localhost:8545 \
       -H "Content-Type: application/json" \
       -d '{"jsonrpc":"2.0","method":"eth_blockNumber","params":[],"id":1}'

curl -X POST http://localhost:8555 \
       -H "Content-Type: application/json" \
       -d '{"jsonrpc":"2.0","method":"eth_blockNumber","params":[],"id":1}'

```


## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests if applicable
5. Submit a pull request

## License

This project is licensed under the MIT License - see the LICENSE file for details.

## Support

For issues and questions:
- Check the troubleshooting section
- Review the logs
- Open an issue on GitHub