.PHONY: setup start stop clean logs shell ingest queries

# Full setup - starts Neo4j, installs deps, seeds data
setup:
	./setup.sh

# Start Neo4j in background
start:
	docker compose up -d
	@echo ""
	@echo "Neo4j running at http://localhost:7474"
	@echo "Credentials: neo4j / graphmaster"

# Stop Neo4j
stop:
	docker compose down

# Stop and remove all data
clean:
	docker compose down -v
	@echo "All data removed."

# View Neo4j logs
logs:
	docker compose logs -f

# Open Cypher shell
shell:
	docker compose exec neo4j cypher-shell -u neo4j -p graphmaster

# Run ingestion
ingest:
	npm run ingest

# Run sample queries
queries:
	npm run queries
