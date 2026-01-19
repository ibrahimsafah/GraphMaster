/**
 * Graphmaster Neo4j Ingestion Script
 * 
 * This script loads validated JSON data into Neo4j using idempotent MERGE operations.
 * Safe to run multiple times - will update existing nodes and relationships.
 * 
 * Usage: npx ts-node src/scripts/ingest.ts
 */

import { Session } from 'neo4j-driver';
import { getSession, closeDriver, verifyConnection } from './db';
import {
  DomainSchema,
  LayoutSchema,
  ReasoningTaskSchema,
  GraphPatternSchema,
  ConstraintSchema,
  FailureModeSchema,
  Domain,
  Layout,
  ReasoningTask,
  GraphPattern,
  Constraint,
  FailureMode,
} from '../types';
import { RelationshipTypes, Relationship } from '../types/relationships';
import { z } from 'zod';
import * as fs from 'fs';
import * as path from 'path';

// =============================================================================
// DATA LOADING & VALIDATION
// =============================================================================

function loadJson<T>(filePath: string, schema: z.ZodSchema<T>): T[] {
  const fullPath = path.resolve(__dirname, '../data', filePath);
  const raw = fs.readFileSync(fullPath, 'utf-8');
  const data = JSON.parse(raw);
  
  if (!Array.isArray(data)) {
    throw new Error(`Expected array in ${filePath}`);
  }
  
  const validated: T[] = [];
  for (let i = 0; i < data.length; i++) {
    const result = schema.safeParse(data[i]);
    if (!result.success) {
      console.error(`Validation error in ${filePath}[${i}]:`, result.error.format());
      throw new Error(`Validation failed for ${filePath}[${i}]`);
    }
    validated.push(result.data);
  }
  
  console.log(`✓ Loaded and validated ${validated.length} items from ${filePath}`);
  return validated;
}

interface RelationshipsData {
  domainPatterns: Relationship[];
  domainTasks: Relationship[];
  layoutSupportsTasks: Relationship[];
  layoutObscuresTasks: Relationship[];
  layoutWorksWithPatterns: Relationship[];
  layoutIncompatibleWithPatterns: Relationship[];
  layoutRequiresConstraints: Relationship[];
  patternHasConstraints: Relationship[];
  failureModeViolatesConstraint: Relationship[];
  layoutCanCauseFailure: Relationship[];
}

function loadRelationships(): RelationshipsData {
  const fullPath = path.resolve(__dirname, '../data', 'relationships.json');
  const raw = fs.readFileSync(fullPath, 'utf-8');
  const data = JSON.parse(raw) as RelationshipsData;
  console.log(`✓ Loaded relationships from relationships.json`);
  return data;
}

// =============================================================================
// SCHEMA SETUP
// =============================================================================

async function createConstraints(session: Session): Promise<void> {
  console.log('\n📋 Creating uniqueness constraints...');
  
  const constraints = [
    { label: 'Domain', property: 'id' },
    { label: 'Layout', property: 'id' },
    { label: 'ReasoningTask', property: 'id' },
    { label: 'GraphPattern', property: 'id' },
    { label: 'Constraint', property: 'id' },
    { label: 'FailureMode', property: 'id' },
    { label: 'ExampleGraph', property: 'id' },
  ];
  
  for (const { label, property } of constraints) {
    try {
      await session.run(`
        CREATE CONSTRAINT ${label.toLowerCase()}_${property}_unique IF NOT EXISTS
        FOR (n:${label})
        REQUIRE n.${property} IS UNIQUE
      `);
      console.log(`  ✓ Constraint on ${label}.${property}`);
    } catch (error: any) {
      // Constraint might already exist in older format
      if (!error.message.includes('already exists')) {
        console.warn(`  ⚠ Warning creating constraint on ${label}.${property}:`, error.message);
      }
    }
  }
}

async function createIndexes(session: Session): Promise<void> {
  console.log('\n📇 Creating indexes...');
  
  const indexes = [
    { label: 'Domain', property: 'name' },
    { label: 'Domain', property: 'slug' },
    { label: 'Layout', property: 'name' },
    { label: 'ReasoningTask', property: 'name' },
    { label: 'GraphPattern', property: 'name' },
    { label: 'Constraint', property: 'name' },
    { label: 'FailureMode', property: 'name' },
  ];
  
  for (const { label, property } of indexes) {
    try {
      await session.run(`
        CREATE INDEX ${label.toLowerCase()}_${property}_index IF NOT EXISTS
        FOR (n:${label})
        ON (n.${property})
      `);
      console.log(`  ✓ Index on ${label}.${property}`);
    } catch (error: any) {
      if (!error.message.includes('already exists')) {
        console.warn(`  ⚠ Warning creating index on ${label}.${property}:`, error.message);
      }
    }
  }
}

// =============================================================================
// NODE INGESTION
// =============================================================================

async function ingestNodes<T extends { id: string }>(
  session: Session,
  label: string,
  nodes: T[]
): Promise<number> {
  let count = 0;
  
  for (const node of nodes) {
    // Remove undefined values and prepare properties
    const props = Object.fromEntries(
      Object.entries(node).filter(([_, v]) => v !== undefined)
    );
    
    // Handle nested objects by JSON-stringifying them
    const flatProps: Record<string, any> = {};
    for (const [key, value] of Object.entries(props)) {
      if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
        flatProps[key] = JSON.stringify(value);
      } else if (Array.isArray(value)) {
        flatProps[key] = value;
      } else {
        flatProps[key] = value;
      }
    }
    
    await session.run(
      `
      MERGE (n:${label} {id: $id})
      ON CREATE SET n = $props, n.createdAt = datetime()
      ON MATCH SET n += $props, n.updatedAt = datetime()
      `,
      { id: node.id, props: flatProps }
    );
    count++;
  }
  
  console.log(`  ✓ Ingested ${count} ${label} nodes`);
  return count;
}

// =============================================================================
// RELATIONSHIP INGESTION
// =============================================================================

async function ingestRelationships(
  session: Session,
  relationships: Relationship[],
  sourceLabel: string,
  targetLabel: string,
  relType: string
): Promise<number> {
  let count = 0;
  
  for (const rel of relationships) {
    const props = rel.properties || {};
    
    await session.run(
      `
      MATCH (source:${sourceLabel} {id: $sourceId})
      MATCH (target:${targetLabel} {id: $targetId})
      MERGE (source)-[r:${relType}]->(target)
      ON CREATE SET r = $props, r.createdAt = datetime()
      ON MATCH SET r += $props, r.updatedAt = datetime()
      `,
      {
        sourceId: rel.sourceId,
        targetId: rel.targetId,
        props,
      }
    );
    count++;
  }
  
  console.log(`  ✓ Created ${count} ${relType} relationships`);
  return count;
}

// =============================================================================
// MAIN INGESTION ORCHESTRATOR
// =============================================================================

interface IngestionStats {
  nodes: Record<string, number>;
  relationships: Record<string, number>;
  totalNodes: number;
  totalRelationships: number;
  duration: number;
}

async function ingest(): Promise<IngestionStats> {
  const startTime = Date.now();
  const stats: IngestionStats = {
    nodes: {},
    relationships: {},
    totalNodes: 0,
    totalRelationships: 0,
    duration: 0,
  };
  
  // Verify connection
  const connected = await verifyConnection();
  if (!connected) {
    throw new Error('Cannot connect to Neo4j');
  }
  
  // Load and validate all data
  console.log('\n📂 Loading and validating data...');
  const domains = loadJson<Domain>('domains.json', DomainSchema);
  const layouts = loadJson<Layout>('layouts.json', LayoutSchema);
  const tasks = loadJson<ReasoningTask>('reasoning-tasks.json', ReasoningTaskSchema);
  const patterns = loadJson<GraphPattern>('graph-patterns.json', GraphPatternSchema);
  const constraints = loadJson<Constraint>('constraints.json', ConstraintSchema);
  const failureModes = loadJson<FailureMode>('failure-modes.json', FailureModeSchema);
  const relationships = loadRelationships();
  
  const session = getSession();
  
  try {
    // Create schema
    await createConstraints(session);
    await createIndexes(session);
    
    // Ingest nodes
    console.log('\n📥 Ingesting nodes...');
    stats.nodes['Domain'] = await ingestNodes(session, 'Domain', domains);
    stats.nodes['Layout'] = await ingestNodes(session, 'Layout', layouts);
    stats.nodes['ReasoningTask'] = await ingestNodes(session, 'ReasoningTask', tasks);
    stats.nodes['GraphPattern'] = await ingestNodes(session, 'GraphPattern', patterns);
    stats.nodes['Constraint'] = await ingestNodes(session, 'Constraint', constraints);
    stats.nodes['FailureMode'] = await ingestNodes(session, 'FailureMode', failureModes);
    
    stats.totalNodes = Object.values(stats.nodes).reduce((a, b) => a + b, 0);
    
    // Ingest relationships
    console.log('\n🔗 Ingesting relationships...');
    
    stats.relationships['HAS_PATTERN'] = await ingestRelationships(
      session, relationships.domainPatterns, 'Domain', 'GraphPattern', 'HAS_PATTERN'
    );
    
    stats.relationships['REQUIRES_TASK'] = await ingestRelationships(
      session, relationships.domainTasks, 'Domain', 'ReasoningTask', 'REQUIRES_TASK'
    );
    
    stats.relationships['SUPPORTS_TASK'] = await ingestRelationships(
      session, relationships.layoutSupportsTasks, 'Layout', 'ReasoningTask', 'SUPPORTS_TASK'
    );
    
    stats.relationships['OBSCURES_TASK'] = await ingestRelationships(
      session, relationships.layoutObscuresTasks, 'Layout', 'ReasoningTask', 'OBSCURES_TASK'
    );
    
    stats.relationships['WORKS_WITH'] = await ingestRelationships(
      session, relationships.layoutWorksWithPatterns, 'Layout', 'GraphPattern', 'WORKS_WITH'
    );
    
    stats.relationships['INCOMPATIBLE_WITH'] = await ingestRelationships(
      session, relationships.layoutIncompatibleWithPatterns, 'Layout', 'GraphPattern', 'INCOMPATIBLE_WITH'
    );
    
    stats.relationships['REQUIRES_CONSTRAINT'] = await ingestRelationships(
      session, relationships.layoutRequiresConstraints, 'Layout', 'Constraint', 'REQUIRES_CONSTRAINT'
    );
    
    stats.relationships['HAS_CONSTRAINT'] = await ingestRelationships(
      session, relationships.patternHasConstraints, 'GraphPattern', 'Constraint', 'HAS_CONSTRAINT'
    );
    
    stats.relationships['VIOLATES_CONSTRAINT'] = await ingestRelationships(
      session, relationships.failureModeViolatesConstraint, 'FailureMode', 'Constraint', 'VIOLATES_CONSTRAINT'
    );
    
    stats.relationships['CAN_CAUSE'] = await ingestRelationships(
      session, relationships.layoutCanCauseFailure, 'Layout', 'FailureMode', 'CAN_CAUSE'
    );
    
    stats.totalRelationships = Object.values(stats.relationships).reduce((a, b) => a + b, 0);
    
  } finally {
    await session.close();
  }
  
  stats.duration = Date.now() - startTime;
  return stats;
}

// =============================================================================
// CLI ENTRYPOINT
// =============================================================================

async function main() {
  console.log('╔════════════════════════════════════════════════════════════╗');
  console.log('║           GRAPHMASTER NEO4J INGESTION                      ║');
  console.log('╚════════════════════════════════════════════════════════════╝');
  
  try {
    const stats = await ingest();
    
    console.log('\n╔════════════════════════════════════════════════════════════╗');
    console.log('║                    INGESTION COMPLETE                      ║');
    console.log('╠════════════════════════════════════════════════════════════╣');
    console.log(`║  Total Nodes:         ${String(stats.totalNodes).padStart(6)}                            ║`);
    console.log(`║  Total Relationships: ${String(stats.totalRelationships).padStart(6)}                            ║`);
    console.log(`║  Duration:            ${String(stats.duration + 'ms').padStart(6)}                            ║`);
    console.log('╚════════════════════════════════════════════════════════════╝');
    
    console.log('\n📊 Breakdown:');
    console.log('  Nodes:');
    for (const [label, count] of Object.entries(stats.nodes)) {
      console.log(`    - ${label}: ${count}`);
    }
    console.log('  Relationships:');
    for (const [type, count] of Object.entries(stats.relationships)) {
      console.log(`    - ${type}: ${count}`);
    }
    
  } catch (error) {
    console.error('\n❌ Ingestion failed:', error);
    process.exit(1);
  } finally {
    await closeDriver();
  }
}

main();
