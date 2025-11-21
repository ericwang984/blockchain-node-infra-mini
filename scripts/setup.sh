#!/bin/bash

set -e

echo "🚀 Setting up Mini Alchemy Blockchain Infrastructure..."

# Check if Docker is running
if ! docker info > /dev/null 2>&1; then
    echo "❌ Docker is not running. Please start Docker first."
    exit 1
fi

# Check if Docker Compose is available
if ! command -v docker-compose > /dev/null 2>&1; then
    echo "❌ Docker Compose is not installed. Please install Docker Compose first."
    exit 1
fi

# Create necessary directories
echo "📁 Creating directories..."
mkdir -p nginx/ssl
mkdir -p logs

# Generate SSL certificates if they don't exist
if [ ! -f nginx/ssl/cert.pem ]; then
    echo "🔐 Generating SSL certificates..."
    openssl req -x509 -nodes -days 365 -newkey rsa:2048 \
        -keyout nginx/ssl/key.pem \
        -out nginx/ssl/cert.pem \
        -subj "/C=US/ST=State/L=City/O=Blockchain/CN=localhost"
    echo "✅ SSL certificates generated"
else
    echo "✅ SSL certificates already exist"
fi

# Copy environment file if it doesn't exist
if [ ! -f .env ]; then
    echo "📝 Creating environment file..."
    cp .env.example .env
    echo "⚠️  Please edit .env file with your configuration"
else
    echo "✅ Environment file already exists"
fi

# Build and start services
echo "🏗️  Building Docker images..."
docker-compose build

echo "🚀 Starting services..."
docker-compose up -d

# Wait for services to be ready
echo "⏳ Waiting for services to start..."
sleep 30

# Check if services are running
echo "🔍 Checking service status..."
docker-compose ps

# Test API Gateway
echo "🧪 Testing API Gateway..."
if curl -f http://localhost/health > /dev/null 2>&1; then
    echo "✅ API Gateway is responding"
else
    echo "❌ API Gateway is not responding"
fi

echo ""
echo "🎉 Setup completed!"
echo ""
echo "📊 Access your services:"
echo "   • API Gateway: http://localhost (HTTP) or https://localhost (HTTPS)"
echo "   • Grafana: http://localhost:3001 (admin/admin123)"
echo "   • Prometheus: http://localhost:9090"
echo "   • Ethereum Node 1: http://localhost:8545"
echo "   • Ethereum Node 2: http://localhost:8555"
echo ""
echo "🔑 Example API call:"
echo "   curl -H \"X-API-Key: test-api-key-123\" \\"
echo "        -H \"Content-Type: application/json\" \\"
echo "        -X POST https://localhost/api \\"
echo "        -d '{\"jsonrpc\":\"2.0\",\"method\":\"eth_blockNumber\",\"params\":[],\"id\":1}'"
echo ""
echo "📖 For more information, see README.md"