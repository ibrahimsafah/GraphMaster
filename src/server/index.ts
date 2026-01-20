import express from 'express';
import cors from 'cors';
import { ApolloServer } from '@apollo/server';
import { expressMiddleware } from '@apollo/server/express4';
import { typeDefs } from './graphql/typeDefs';
import { resolvers } from './graphql/resolvers';
import { buildContext } from './graphql/context';
import { closeDriver } from './db';

const port = Number(process.env.API_PORT) || 4000;

async function startServer() {
  const app = express();
  const server = new ApolloServer({
    typeDefs,
    resolvers,
  });

  await server.start();

  app.use(cors());
  app.get('/health', (_req, res) => {
    res.status(200).json({ status: 'ok' });
  });

  app.use(
    '/graphql',
    express.json(),
    // Apollo bundles its own Express types; cast to avoid duplicate type mismatch.
    expressMiddleware(server, {
      context: async () => buildContext(),
    }) as any
  );

  const httpServer = app.listen(port, () => {
    console.log(`GraphQL API ready at http://localhost:${port}/graphql`);
  });

  const shutdown = async () => {
    httpServer.close(async () => {
      await closeDriver();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

startServer().catch((error) => {
  console.error('Failed to start GraphQL server:', error);
  process.exit(1);
});
