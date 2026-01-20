import neo4j, { Driver, Session } from 'neo4j-driver';
import dotenv from 'dotenv';

dotenv.config();

export interface Neo4jConfig {
  uri: string;
  user: string;
  password: string;
  database?: string;
}

function getConfig(): Neo4jConfig {
  const uri = process.env.NEO4J_URI;
  const user = process.env.NEO4J_USER;
  const password = process.env.NEO4J_PASSWORD;
  const database = process.env.NEO4J_DATABASE || 'neo4j';

  if (!uri || !user || !password) {
    throw new Error(
      'Missing required environment variables: NEO4J_URI, NEO4J_USER, NEO4J_PASSWORD'
    );
  }

  return { uri, user, password, database };
}

let driver: Driver | null = null;

export function getDriver(): Driver {
  if (!driver) {
    const config = getConfig();
    driver = neo4j.driver(
      config.uri,
      neo4j.auth.basic(config.user, config.password)
    );
  }
  return driver;
}

export function getSession(): Session {
  const config = getConfig();
  return getDriver().session({ database: config.database });
}

export async function closeDriver(): Promise<void> {
  if (driver) {
    await driver.close();
    driver = null;
  }
}

export async function runRead<T>(
  cypher: string,
  params: Record<string, unknown>,
  map: (record: any) => T
): Promise<T[]> {
  const session = getSession();
  try {
    const result = await session.run(cypher, params);
    return result.records.map(map);
  } finally {
    await session.close();
  }
}
