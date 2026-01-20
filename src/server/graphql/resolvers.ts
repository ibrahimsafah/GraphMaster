import { GraphQLScalarType, Kind } from 'graphql';
import {
  listNodes,
  listNodesByLabels,
  getNodeByField,
  getNodeById,
  ListNodesOptions,
} from '../data/nodes';
import { getGraphSnapshot, getSubdomainGraphSnapshot } from '../data/relationships';
import { GraphQLContext } from './context';
import { NodeRecord } from '../data/mappers';

const NODE_LABEL_MAP = {
  DOMAIN: 'Domain',
  SUBDOMAIN: 'Subdomain',
  LAYOUT: 'Layout',
  REASONING_TASK: 'ReasoningTask',
  GRAPH_PATTERN: 'GraphPattern',
  CONSTRAINT: 'Constraint',
  FAILURE_MODE: 'FailureMode',
  GALLERY_ITEM: 'GalleryItem',
} as const;

type NodeLabel = keyof typeof NODE_LABEL_MAP;

const GALLERY_CATEGORY_LABELS = {
  DOMAIN_EXAMPLE: 'DomainExample',
  SEMANTIC_GRAPH: 'SemanticGraph',
  STYLING: 'Styling',
  INTERACTION_EXTENSION: 'InteractionExtension',
  LAYOUT: 'LayoutExample',
  ALGORITHM_VISUALIZATION: 'AlgorithmVisualization',
  STRUCTURE: 'Structure',
  INTEGRATION: 'Integration',
} as const;

const GALLERY_LABEL_SET = new Set<string>(Object.values(GALLERY_CATEGORY_LABELS));

function resolveNodeType(node: NodeRecord): string | null {
  const labels = node.__labels || [];
  if (labels.includes('Domain')) return 'Domain';
  if (labels.includes('Subdomain')) return 'Subdomain';
  if (labels.includes('Layout')) return 'Layout';
  if (labels.includes('ReasoningTask')) return 'ReasoningTask';
  if (labels.includes('GraphPattern')) return 'GraphPattern';
  if (labels.includes('Constraint')) return 'Constraint';
  if (labels.includes('FailureMode')) return 'FailureMode';
  if (labels.includes('GalleryItem') || labels.some((label) => GALLERY_LABEL_SET.has(label))) {
    return 'GalleryItem';
  }
  return null;
}

function enumToDb(value?: string | null): string | undefined {
  if (!value) {
    return undefined;
  }
  return value.toLowerCase().replace(/_/g, '-');
}

function enumFromDb(value?: string | null): string | null {
  if (!value) {
    return null;
  }
  return value.replace(/-/g, '_').toUpperCase();
}

function normalizeListOptions(
  allowedFields: string[],
  pagination?: { limit?: number; offset?: number }
): ListNodesOptions {
  return {
    allowedFields,
    limit: pagination?.limit,
    offset: pagination?.offset,
  };
}

function parseScaleRange(value: unknown): { minNodes?: number; maxNodes?: number } | null {
  if (!value) {
    return null;
  }
  if (typeof value === 'object') {
    return value as { minNodes?: number; maxNodes?: number };
  }
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      if (parsed && typeof parsed === 'object') {
        return parsed as { minNodes?: number; maxNodes?: number };
      }
    } catch {
      return null;
    }
  }
  return null;
}

function resolveGalleryCategory(labels: string[] = []): string | null {
  for (const [category, label] of Object.entries(GALLERY_CATEGORY_LABELS)) {
    if (labels.includes(label)) {
      return category;
    }
  }
  return null;
}

const DateTime = new GraphQLScalarType({
  name: 'DateTime',
  serialize(value) {
    if (value == null) {
      return null;
    }
    if (typeof value === 'string') {
      return value;
    }
    if (value instanceof Date) {
      return value.toISOString();
    }
    if (typeof (value as { toString?: () => string }).toString === 'function') {
      return (value as { toString: () => string }).toString();
    }
    return String(value);
  },
  parseValue(value) {
    if (typeof value === 'string') {
      return value;
    }
    throw new TypeError('DateTime must be provided as an ISO string');
  },
  parseLiteral(ast) {
    if (ast.kind === Kind.STRING) {
      return ast.value;
    }
    return null;
  },
});

export const resolvers = {
  DateTime,
  Node: {
    __resolveType(node: NodeRecord) {
      return resolveNodeType(node);
    },
  },
  Query: {
    node: (_: unknown, args: { id: string }) => getNodeById(args.id),
    nodes: (
      _: unknown,
      args: {
        labels?: NodeLabel[];
        filter?: { nameContains?: string };
        pagination?: { limit?: number; offset?: number };
      }
    ) => {
      const labelEnums = args.labels?.length
        ? args.labels
        : (Object.keys(NODE_LABEL_MAP) as NodeLabel[]);
      const labels = labelEnums.map((label) => NODE_LABEL_MAP[label]);
      const options: ListNodesOptions = {
        ...normalizeListOptions(['name'], args.pagination),
        contains: args.filter?.nameContains
          ? { name: args.filter.nameContains }
          : undefined,
      };
      return listNodesByLabels(labels, options);
    },
    domains: (
      _: unknown,
      args: {
        filter?: {
          slug?: string;
          category?: string;
          nameContains?: string;
          useCase?: string;
        };
        pagination?: { limit?: number; offset?: number };
      }
    ) => {
      const options: ListNodesOptions = {
        ...normalizeListOptions(['slug', 'category', 'name', 'useCases'], args.pagination),
        equals: {},
        contains: {},
        any: {},
      };
      if (args.filter?.slug) {
        options.equals!.slug = args.filter.slug;
      }
      if (args.filter?.category) {
        options.equals!.category = enumToDb(args.filter.category);
      }
      if (args.filter?.nameContains) {
        options.contains!.name = args.filter.nameContains;
      }
      if (args.filter?.useCase) {
        options.any!.useCases = args.filter.useCase;
      }
      return listNodes('Domain', options);
    },
    domain: (_: unknown, args: { slug: string }) =>
      getNodeByField('Domain', 'slug', args.slug),
    subdomains: (
      _: unknown,
      args: {
        filter?: { slug?: string; nameContains?: string };
        pagination?: { limit?: number; offset?: number };
      }
    ) => {
      const options: ListNodesOptions = {
        ...normalizeListOptions(['slug', 'name'], args.pagination),
        equals: {},
        contains: {},
      };
      if (args.filter?.slug) {
        options.equals!.slug = args.filter.slug;
      }
      if (args.filter?.nameContains) {
        options.contains!.name = args.filter.nameContains;
      }
      return listNodes('Subdomain', options);
    },
    layouts: (
      _: unknown,
      args: {
        filter?: {
          family?: string;
          supportsCompound?: boolean;
          supportsDirected?: boolean;
          nameContains?: string;
        };
        pagination?: { limit?: number; offset?: number };
      }
    ) => {
      const options: ListNodesOptions = {
        ...normalizeListOptions(
          ['family', 'supportsCompound', 'supportsDirected', 'name'],
          args.pagination
        ),
        equals: {},
        contains: {},
      };
      if (args.filter?.family) {
        options.equals!.family = enumToDb(args.filter.family);
      }
      if (typeof args.filter?.supportsCompound === 'boolean') {
        options.equals!.supportsCompound = args.filter.supportsCompound;
      }
      if (typeof args.filter?.supportsDirected === 'boolean') {
        options.equals!.supportsDirected = args.filter.supportsDirected;
      }
      if (args.filter?.nameContains) {
        options.contains!.name = args.filter.nameContains;
      }
      return listNodes('Layout', options);
    },
    reasoningTasks: (
      _: unknown,
      args: {
        filter?: {
          outputType?: string;
          complexity?: string;
          nameContains?: string;
          verb?: string;
        };
        pagination?: { limit?: number; offset?: number };
      }
    ) => {
      const options: ListNodesOptions = {
        ...normalizeListOptions(['outputType', 'complexity', 'name', 'verbs'], args.pagination),
        equals: {},
        contains: {},
        any: {},
      };
      if (args.filter?.outputType) {
        options.equals!.outputType = enumToDb(args.filter.outputType);
      }
      if (args.filter?.complexity) {
        options.equals!.complexity = enumToDb(args.filter.complexity);
      }
      if (args.filter?.nameContains) {
        options.contains!.name = args.filter.nameContains;
      }
      if (args.filter?.verb) {
        options.any!.verbs = args.filter.verb;
      }
      return listNodes('ReasoningTask', options);
    },
    graphPatterns: (
      _: unknown,
      args: {
        filter?: {
          topology?: string;
          density?: string;
          directed?: boolean;
          compound?: boolean;
          nameContains?: string;
        };
        pagination?: { limit?: number; offset?: number };
      }
    ) => {
      const options: ListNodesOptions = {
        ...normalizeListOptions(
          ['topology', 'density', 'directed', 'compound', 'name'],
          args.pagination
        ),
        equals: {},
        contains: {},
      };
      if (args.filter?.topology) {
        options.equals!.topology = enumToDb(args.filter.topology);
      }
      if (args.filter?.density) {
        options.equals!.density = enumToDb(args.filter.density);
      }
      if (typeof args.filter?.directed === 'boolean') {
        options.equals!.directed = args.filter.directed;
      }
      if (typeof args.filter?.compound === 'boolean') {
        options.equals!.compound = args.filter.compound;
      }
      if (args.filter?.nameContains) {
        options.contains!.name = args.filter.nameContains;
      }
      return listNodes('GraphPattern', options);
    },
    constraints: (
      _: unknown,
      args: {
        filter?: {
          constraintType?: string;
          severity?: string;
          nameContains?: string;
        };
        pagination?: { limit?: number; offset?: number };
      }
    ) => {
      const options: ListNodesOptions = {
        ...normalizeListOptions(['constraintType', 'severity', 'name'], args.pagination),
        equals: {},
        contains: {},
      };
      if (args.filter?.constraintType) {
        options.equals!.constraintType = enumToDb(args.filter.constraintType);
      }
      if (args.filter?.severity) {
        options.equals!.severity = enumToDb(args.filter.severity);
      }
      if (args.filter?.nameContains) {
        options.contains!.name = args.filter.nameContains;
      }
      return listNodes('Constraint', options);
    },
    failureModes: (
      _: unknown,
      args: {
        filter?: { causeCategory?: string; nameContains?: string };
        pagination?: { limit?: number; offset?: number };
      }
    ) => {
      const options: ListNodesOptions = {
        ...normalizeListOptions(['causeCategory', 'name'], args.pagination),
        equals: {},
        contains: {},
      };
      if (args.filter?.causeCategory) {
        options.equals!.causeCategory = enumToDb(args.filter.causeCategory);
      }
      if (args.filter?.nameContains) {
        options.contains!.name = args.filter.nameContains;
      }
      return listNodes('FailureMode', options);
    },
    galleryItems: (
      _: unknown,
      args: {
        filter?: { category?: keyof typeof GALLERY_CATEGORY_LABELS; nameContains?: string };
        pagination?: { limit?: number; offset?: number };
      }
    ) => {
      const labelSuffix = args.filter?.category
        ? `:${GALLERY_CATEGORY_LABELS[args.filter.category]}`
        : '';
      const label = `GalleryItem${labelSuffix}`;
      const options: ListNodesOptions = {
        ...normalizeListOptions(['name'], args.pagination),
        contains: {},
      };
      if (args.filter?.nameContains) {
        options.contains!.name = args.filter.nameContains;
      }
      return listNodes(label, options);
    },
    graphSnapshot: (_: unknown, args: { domainSlug: string }) =>
      getGraphSnapshot(args.domainSlug),
    subdomainGraphSnapshot: (_: unknown, args: { subdomainSlug: string }) =>
      getSubdomainGraphSnapshot(args.subdomainSlug),
  },
  Domain: {
    category: (domain: NodeRecord) => enumFromDb(domain.category),
    patterns: (domain: NodeRecord, _: unknown, ctx: GraphQLContext) =>
      ctx.loaders.domainPatterns.load(domain.id),
    tasks: (domain: NodeRecord, _: unknown, ctx: GraphQLContext) =>
      ctx.loaders.domainTasks.load(domain.id),
    subdomains: (domain: NodeRecord, _: unknown, ctx: GraphQLContext) =>
      ctx.loaders.domainSubdomains.load(domain.id),
    recommendedGallery: (domain: NodeRecord, _: unknown, ctx: GraphQLContext) =>
      ctx.loaders.domainRecommendedGallery.load(domain.id),
  },
  Subdomain: {
    domain: async (subdomain: NodeRecord, _: unknown, ctx: GraphQLContext) => {
      const domains = await ctx.loaders.subdomainDomain.load(subdomain.id);
      return domains[0] || null;
    },
  },
  Layout: {
    family: (layout: NodeRecord) => enumFromDb(layout.family),
    scaleRange: (layout: NodeRecord) => parseScaleRange(layout.scaleRange),
    supportsTasks: (layout: NodeRecord, _: unknown, ctx: GraphQLContext) =>
      ctx.loaders.layoutSupportsTasks.load(layout.id),
    supportsTaskEdges: async (
      layout: NodeRecord,
      _: unknown,
      ctx: GraphQLContext
    ) => {
      const edges = await ctx.loaders.layoutSupportsTasksWithMeta.load(layout.id);
      return edges.map((edge) => ({
        task: edge.node,
        strength: enumFromDb(edge.properties?.strength as string | undefined),
        reason: typeof edge.properties?.reason === 'string' ? edge.properties.reason : null,
      }));
    },
    obscuresTasks: (layout: NodeRecord, _: unknown, ctx: GraphQLContext) =>
      ctx.loaders.layoutObscuresTasks.load(layout.id),
    obscuresTaskEdges: async (
      layout: NodeRecord,
      _: unknown,
      ctx: GraphQLContext
    ) => {
      const edges = await ctx.loaders.layoutObscuresTasksWithMeta.load(layout.id);
      return edges.map((edge) => ({
        task: edge.node,
        reason: typeof edge.properties?.reason === 'string' ? edge.properties.reason : null,
        workaround:
          typeof edge.properties?.workaround === 'string'
            ? edge.properties.workaround
            : null,
      }));
    },
    worksWithPatterns: (layout: NodeRecord, _: unknown, ctx: GraphQLContext) =>
      ctx.loaders.layoutWorksWithPatterns.load(layout.id),
    incompatibleWithPatterns: (layout: NodeRecord, _: unknown, ctx: GraphQLContext) =>
      ctx.loaders.layoutIncompatibleWithPatterns.load(layout.id),
    requiresConstraints: (layout: NodeRecord, _: unknown, ctx: GraphQLContext) =>
      ctx.loaders.layoutRequiresConstraints.load(layout.id),
    causesFailureModes: (layout: NodeRecord, _: unknown, ctx: GraphQLContext) =>
      ctx.loaders.layoutCausesFailure.load(layout.id),
  },
  ReasoningTask: {
    outputType: (task: NodeRecord) => enumFromDb(task.outputType),
    complexity: (task: NodeRecord) => enumFromDb(task.complexity),
    supportingLayouts: (task: NodeRecord, _: unknown, ctx: GraphQLContext) =>
      ctx.loaders.taskSupportingLayouts.load(task.id),
    obscuringLayouts: (task: NodeRecord, _: unknown, ctx: GraphQLContext) =>
      ctx.loaders.taskObscuringLayouts.load(task.id),
    requiredByDomains: (task: NodeRecord, _: unknown, ctx: GraphQLContext) =>
      ctx.loaders.taskRequiredByDomains.load(task.id),
  },
  GraphPattern: {
    topology: (pattern: NodeRecord) => enumFromDb(pattern.topology),
    density: (pattern: NodeRecord) => enumFromDb(pattern.density),
    constraints: (pattern: NodeRecord, _: unknown, ctx: GraphQLContext) =>
      ctx.loaders.patternConstraints.load(pattern.id),
    domains: (pattern: NodeRecord, _: unknown, ctx: GraphQLContext) =>
      ctx.loaders.patternDomains.load(pattern.id),
    layouts: (pattern: NodeRecord, _: unknown, ctx: GraphQLContext) =>
      ctx.loaders.patternLayouts.load(pattern.id),
    causesFailureModes: (pattern: NodeRecord, _: unknown, ctx: GraphQLContext) =>
      ctx.loaders.patternCausesFailure.load(pattern.id),
  },
  Constraint: {
    constraintType: (constraint: NodeRecord) => enumFromDb(constraint.constraintType),
    severity: (constraint: NodeRecord) => enumFromDb(constraint.severity),
    patterns: (constraint: NodeRecord, _: unknown, ctx: GraphQLContext) =>
      ctx.loaders.constraintPatterns.load(constraint.id),
    layouts: (constraint: NodeRecord, _: unknown, ctx: GraphQLContext) =>
      ctx.loaders.constraintLayouts.load(constraint.id),
    failureModes: (constraint: NodeRecord, _: unknown, ctx: GraphQLContext) =>
      ctx.loaders.constraintFailureModes.load(constraint.id),
  },
  FailureMode: {
    causeCategory: (failure: NodeRecord) => enumFromDb(failure.causeCategory),
    violates: (failure: NodeRecord, _: unknown, ctx: GraphQLContext) =>
      ctx.loaders.failureViolatesConstraint.load(failure.id),
    causedByLayouts: (failure: NodeRecord, _: unknown, ctx: GraphQLContext) =>
      ctx.loaders.failureCausedByLayouts.load(failure.id),
    causedByPatterns: (failure: NodeRecord, _: unknown, ctx: GraphQLContext) =>
      ctx.loaders.failureCausedByPatterns.load(failure.id),
  },
  GalleryItem: {
    category: (item: NodeRecord) => resolveGalleryCategory(item.__labels),
    impliedMeaning: (item: NodeRecord) => item.impliedMeaning ?? item.description ?? '',
    recommendedForDomains: (item: NodeRecord, _: unknown, ctx: GraphQLContext) =>
      ctx.loaders.galleryRecommendedDomains.load(item.id),
  },
};
