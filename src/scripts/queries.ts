/**
 * Graphmaster Sample Queries
 * 
 * Demonstrates the kinds of questions Graphmaster can answer.
 * Run with: npx ts-node src/scripts/queries.ts
 */

import { getSession, closeDriver, verifyConnection } from './db';

async function runQuery(name: string, query: string, params: Record<string, any> = {}) {
  const session = getSession();
  try {
    console.log(`\n${'═'.repeat(60)}`);
    console.log(`📊 ${name}`);
    console.log(`${'─'.repeat(60)}`);
    console.log(`Query: ${query.trim().split('\n').map(l => l.trim()).join(' ').substring(0, 80)}...`);
    console.log(`${'─'.repeat(60)}`);
    
    const result = await session.run(query, params);
    
    if (result.records.length === 0) {
      console.log('(No results)');
    } else {
      for (const record of result.records) {
        const obj: Record<string, any> = {};
        const keys = record.keys as string[];
        for (const key of keys) {
          const value = record.get(key);
          obj[key] = value?.properties ? value.properties : value;
        }
        console.log(JSON.stringify(obj, null, 2));
      }
    }
    
    console.log(`\nReturned ${result.records.length} record(s)`);
  } finally {
    await session.close();
  }
}

async function main() {
  console.log('╔════════════════════════════════════════════════════════════╗');
  console.log('║           GRAPHMASTER SAMPLE QUERIES                       ║');
  console.log('╚════════════════════════════════════════════════════════════╝');

  const connected = await verifyConnection();
  if (!connected) {
    console.error('Cannot connect to Neo4j');
    process.exit(1);
  }

  // Query 1: What layouts work best for ITSM domain?
  await runQuery(
    'Which layouts support the reasoning tasks that ITSM requires?',
    `
    MATCH (d:Domain {slug: 'itsm'})-[:REQUIRES_TASK]->(t:ReasoningTask)
    MATCH (l:Layout)-[:SUPPORTS_TASK]->(t)
    RETURN DISTINCT l.name as layout, collect(DISTINCT t.name) as supportedTasks
    ORDER BY size(collect(DISTINCT t.name)) DESC
    LIMIT 5
    `
  );

  // Query 2: What are the failure modes for Dagre?
  await runQuery(
    'What failure modes can Dagre layout cause?',
    `
    MATCH (l:Layout {name: 'Dagre'})-[:CAN_CAUSE]->(f:FailureMode)
    RETURN f.name as failureMode, f.symptom as symptom, f.mitigations as mitigations
    `
  );

  // Query 3: Which layouts are incompatible with cyclic graphs?
  await runQuery(
    'Which layouts cannot handle cyclic graphs?',
    `
    MATCH (l:Layout)-[:INCOMPATIBLE_WITH]->(p:GraphPattern {topology: 'cyclic'})
    RETURN l.name as layout, l.family as family, l.cognitiveAffordance as affordance
    `
  );

  // Query 4: For root-cause analysis, which layout should I use?
  await runQuery(
    'Which layouts best support root-cause analysis?',
    `
    MATCH (l:Layout)-[r:SUPPORTS_TASK]->(t:ReasoningTask {name: 'Root Cause Analysis'})
    RETURN l.name as layout, r.strength as strength, l.cognitiveAffordance as affordance
    ORDER BY 
      CASE r.strength 
        WHEN 'strong' THEN 1 
        WHEN 'moderate' THEN 2 
        ELSE 3 
      END
    `
  );

  // Query 5: What constraints does a DAG pattern have?
  await runQuery(
    'What constraints apply to DAG patterns?',
    `
    MATCH (p:GraphPattern {name: 'Directed Acyclic Graph (DAG)'})-[:HAS_CONSTRAINT]->(c:Constraint)
    RETURN c.name as constraint, c.rule as rule, c.severity as severity
    `
  );

  // Query 6: Full recommendation path: Domain -> Pattern -> Layout
  await runQuery(
    'Complete recommendation: ITSM domain -> patterns -> compatible layouts',
    `
    MATCH (d:Domain {slug: 'itsm'})-[:HAS_PATTERN]->(p:GraphPattern)
    MATCH (l:Layout)-[:WORKS_WITH]->(p)
    RETURN d.name as domain, p.name as pattern, collect(DISTINCT l.name) as compatibleLayouts
    `
  );

  // Query 7: What breaks if I violate acyclicity constraint?
  await runQuery(
    'What failure modes occur when acyclicity constraint is violated?',
    `
    MATCH (f:FailureMode)-[:VIOLATES_CONSTRAINT]->(c:Constraint {name: 'Acyclicity'})
    RETURN f.name as failureMode, f.symptom as symptom, f.cognitiveImpact as impact
    `
  );

  // Query 8: Graph statistics
  await runQuery(
    'Graphmaster knowledge graph statistics',
    `
    MATCH (n)
    WITH labels(n)[0] as label, count(*) as count
    RETURN label, count
    ORDER BY count DESC
    `
  );

  await closeDriver();
  
  console.log('\n╔════════════════════════════════════════════════════════════╗');
  console.log('║                    QUERIES COMPLETE                        ║');
  console.log('╚════════════════════════════════════════════════════════════╝');
}

main();
