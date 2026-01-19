#!/bin/bash
set -e

echo "╔════════════════════════════════════════════════════════════╗"
echo "║              GRAPHMASTER - Quick Setup                     ║"
echo "╚════════════════════════════════════════════════════════════╝"
echo ""

# Check for Docker
if ! command -v docker &> /dev/null; then
    echo "❌ Docker is required but not installed."
    echo "   Install Docker: https://docs.docker.com/get-docker/"
    exit 1
fi

# Check for Node.js
if ! command -v node &> /dev/null; then
    echo "❌ Node.js is required but not installed."
    echo "   Install Node.js 18+: https://nodejs.org/"
    exit 1
fi

# Determine docker compose command
if docker compose version &> /dev/null 2>&1; then
    DC="docker compose"
else
    DC="docker-compose"
fi

echo "🐳 Starting Neo4j..."
$DC up -d

echo "⏳ Waiting for Neo4j to be ready..."
until curl -s http://localhost:7474 > /dev/null 2>&1; do
    sleep 2
done
echo "✓ Neo4j is ready"

echo ""
echo "📦 Installing dependencies..."
npm install

echo ""
echo "🌱 Seeding data..."
cp -n .env.example .env 2>/dev/null || true
npm run ingest

echo ""
echo "╔════════════════════════════════════════════════════════════╗"
echo "║                     SETUP COMPLETE                         ║"
echo "╠════════════════════════════════════════════════════════════╣"
echo "║                                                            ║"
echo "║  Neo4j Browser:  http://localhost:7474                     ║"
echo "║  Credentials:    neo4j / graphmaster                       ║"
echo "║                                                            ║"
echo "║  Run sample queries:   npm run queries                     ║"
echo "║  Stop Neo4j:           docker compose down                 ║"
echo "║                                                            ║"
echo "╚════════════════════════════════════════════════════════════╝"
