/**
 * Graphmaster Node Count Report
 *
 * Prints total node count and counts by label.
 * Run with: npx ts-node src/scripts/node-counts.ts
 */

import { closeDriver, getSession, verifyConnection } from './db';

function toNumber(value: any): number {
  if (typeof value === 'number') {
    return value;
  }
  if (value && typeof value.toNumber === 'function') {
    return value.toNumber();
  }
  return Number(value);
}

async function main() {
  console.log('╔════════════════════════════════════════════════════════════╗');
  console.log('║           GRAPHMASTER NODE COUNT REPORT                    ║');
  console.log('╚════════════════════════════════════════════════════════════╝');

  const connected = await verifyConnection();
  if (!connected) {
    console.error('Cannot connect to Neo4j');
    process.exit(1);
  }

  const session = getSession();
  try {
    const totalResult = await session.run(`
      MATCH (n)
      RETURN count(n) as total
    `);
    const total = toNumber(totalResult.records[0]?.get('total'));

    const labelResult = await session.run(`
      MATCH (n)
      UNWIND labels(n) as label
      RETURN label, count(*) as count
      ORDER BY count DESC, label ASC
    `);

    console.log(`\nTotal nodes: ${total}`);
    console.log('\nCounts by label (multi-labeled nodes count toward each label):');

    for (const record of labelResult.records) {
      const label = record.get('label');
      const count = toNumber(record.get('count'));
      console.log(`  - ${label}: ${count}`);
    }
  } finally {
    await session.close();
    await closeDriver();
  }
}

main();
