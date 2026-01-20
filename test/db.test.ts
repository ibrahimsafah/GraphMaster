import assert from 'node:assert/strict';
import { after, afterEach, beforeEach, test } from 'node:test';
const originalEnv = { ...process.env };
const neo4jPath = require.resolve('neo4j-driver');
const originalNeo4j = require.cache[neo4jPath];

type CallRecord = Record<string, unknown>;

let driverCalls: CallRecord[] = [];
let authCalls: CallRecord[] = [];
let sessionCalls: CallRecord[] = [];
let closeCalls = 0;
let sessionFactory: () => { run: () => Promise<void>; close: () => Promise<void> };

const mockDriver = {
  session: (options?: Record<string, unknown>) => {
    sessionCalls.push(options ?? {});
    return sessionFactory();
  },
  close: async () => {
    closeCalls += 1;
  },
};

const mockNeo4j = {
  auth: {
    basic: (user: string, password: string) => {
      authCalls.push({ user, password });
      return { user, password };
    },
  },
  driver: (uri: string, auth: unknown) => {
    driverCalls.push({ uri, auth });
    return mockDriver;
  },
};

function installNeo4jMock() {
  require.cache[neo4jPath] = {
    id: neo4jPath,
    filename: neo4jPath,
    loaded: true,
    exports: mockNeo4j,
  } as NodeModule;
}

function restoreNeo4jMock() {
  if (originalNeo4j) {
    require.cache[neo4jPath] = originalNeo4j;
  } else {
    delete require.cache[neo4jPath];
  }
}

function resetEnv() {
  for (const key of Object.keys(process.env)) {
    if (!(key in originalEnv)) {
      delete process.env[key];
    }
  }
  Object.assign(process.env, originalEnv);
}

function setRequiredEnv(overrides: Partial<NodeJS.ProcessEnv> = {}) {
  process.env.NEO4J_URI = 'bolt://localhost:7687';
  process.env.NEO4J_USER = 'neo4j';
  process.env.NEO4J_PASSWORD = 'password';
  delete process.env.NEO4J_DATABASE;
  Object.assign(process.env, overrides);
}

function createSpy() {
  const calls: unknown[][] = [];
  const fn = (...args: unknown[]) => {
    calls.push(args);
  };
  return { fn, calls };
}

installNeo4jMock();
const db = require('../src/scripts/db');

beforeEach(() => {
  resetEnv();
  driverCalls = [];
  authCalls = [];
  sessionCalls = [];
  closeCalls = 0;
  sessionFactory = () => ({
    run: async () => {},
    close: async () => {},
  });
});

afterEach(async () => {
  await db.closeDriver();
});

after(() => {
  restoreNeo4jMock();
});

test('getConfig returns values with default database', () => {
  setRequiredEnv();
  const config = db.getConfig();
  assert.deepEqual(config, {
    uri: 'bolt://localhost:7687',
    user: 'neo4j',
    password: 'password',
    database: 'neo4j',
  });
});

test('getConfig throws when required env is missing', () => {
  resetEnv();
  assert.throws(
    () => db.getConfig(),
    /Missing required environment variables/
  );
});

test('getDriver uses singleton and basic auth', () => {
  setRequiredEnv();
  const first = db.getDriver();
  const second = db.getDriver();
  assert.strictEqual(first, second);
  assert.equal(driverCalls.length, 1);
  assert.deepEqual(authCalls, [{ user: 'neo4j', password: 'password' }]);
});

test('getSession passes database from config', () => {
  setRequiredEnv({ NEO4J_DATABASE: 'customdb' });
  const session = db.getSession();
  assert.ok(session);
  assert.equal(sessionCalls.length, 1);
  assert.deepEqual(sessionCalls[0], { database: 'customdb' });
});

test('closeDriver closes and resets the singleton', async () => {
  setRequiredEnv();
  db.getDriver();
  await db.closeDriver();
  assert.equal(closeCalls, 1);
  db.getDriver();
  assert.equal(driverCalls.length, 2);
});

test('verifyConnection returns true and closes session on success', async () => {
  setRequiredEnv();
  let ran = false;
  let closed = false;
  sessionFactory = () => ({
    run: async () => {
      ran = true;
    },
    close: async () => {
      closed = true;
    },
  });
  const logSpy = createSpy();
  const originalLog = console.log;
  console.log = logSpy.fn;
  try {
    const ok = await db.verifyConnection();
    assert.equal(ok, true);
  } finally {
    console.log = originalLog;
  }
  assert.equal(ran, true);
  assert.equal(closed, true);
  assert.ok(
    logSpy.calls.some((call) =>
      String(call[0]).includes('Neo4j connection verified')
    )
  );
});

test('verifyConnection returns false and closes session on failure', async () => {
  setRequiredEnv();
  let closed = false;
  sessionFactory = () => ({
    run: async () => {
      throw new Error('boom');
    },
    close: async () => {
      closed = true;
    },
  });
  const errorSpy = createSpy();
  const originalError = console.error;
  console.error = errorSpy.fn;
  try {
    const ok = await db.verifyConnection();
    assert.equal(ok, false);
  } finally {
    console.error = originalError;
  }
  assert.equal(closed, true);
  assert.ok(
    errorSpy.calls.some((call) =>
      String(call[0]).includes('Neo4j connection failed')
    )
  );
});
