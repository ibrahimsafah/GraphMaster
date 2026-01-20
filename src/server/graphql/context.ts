import { createLoaders } from './loaders';

export type GraphQLContext = {
  loaders: ReturnType<typeof createLoaders>;
};

export function buildContext(): GraphQLContext {
  return {
    loaders: createLoaders(),
  };
}
