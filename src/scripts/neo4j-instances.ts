/**
 * Graphmaster Neo4j Instance Report
 *
 * Lists running Neo4j Docker containers and checks default local ports.
 * Run with: npx ts-node src/scripts/neo4j-instances.ts
 */

import { execFile } from 'child_process';
import { promisify } from 'util';
import net from 'net';

const execFileAsync = promisify(execFile);

interface DockerContainer {
  id: string;
  image: string;
  name: string;
  ports: string;
  status: string;
}

async function listDockerNeo4j(): Promise<{
  containers: DockerContainer[];
  error?: string;
}> {
  try {
    const { stdout } = await execFileAsync('docker', [
      'ps',
      '--format',
      '{{.ID}}\t{{.Image}}\t{{.Names}}\t{{.Ports}}\t{{.Status}}',
    ]);

    const containers: DockerContainer[] = [];
    for (const line of stdout.trim().split('\n')) {
      if (!line.trim()) {
        continue;
      }
      const [id, image, name, ports = '', status = ''] = line.split('\t');
      const haystack = `${image} ${name}`.toLowerCase();
      if (!haystack.includes('neo4j')) {
        continue;
      }
      containers.push({ id, image, name, ports, status });
    }

    return { containers };
  } catch (error: any) {
    return { containers: [], error: error?.message || String(error) };
  }
}

async function checkPort(host: string, port: number, timeoutMs = 300): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host, port });
    const done = (open: boolean) => {
      socket.removeAllListeners();
      socket.end();
      socket.destroy();
      resolve(open);
    };

    socket.setTimeout(timeoutMs);
    socket.once('connect', () => done(true));
    socket.once('timeout', () => done(false));
    socket.once('error', () => done(false));
  });
}

async function main() {
  console.log('╔════════════════════════════════════════════════════════════╗');
  console.log('║           GRAPHMASTER NEO4J INSTANCES                      ║');
  console.log('╚════════════════════════════════════════════════════════════╝');

  const docker = await listDockerNeo4j();

  if (docker.error) {
    console.log(`\nDocker: unavailable (${docker.error})`);
  } else if (docker.containers.length === 0) {
    console.log('\nDocker: no running Neo4j containers');
  } else {
    console.log('\nDocker: running Neo4j containers');
    for (const container of docker.containers) {
      console.log(
        `  - ${container.name} | ${container.image} | ${container.status} | ${container.ports}`
      );
    }
  }

  const ports = [7474, 7687];
  console.log('\nLocal ports:');
  for (const port of ports) {
    const open = await checkPort('127.0.0.1', port);
    console.log(`  - ${port}: ${open ? 'open' : 'closed'}`);
  }
}

main();
