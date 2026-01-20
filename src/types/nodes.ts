import { z } from 'zod';

// =============================================================================
// BASE NODE SCHEMA
// =============================================================================

const BaseNodeSchema = z.object({
  id: z.string().min(1).describe('Stable unique identifier'),
  name: z.string().min(1).describe('Human-readable name'),
  description: z.string().optional().describe('Detailed description'),
  createdAt: z.string().datetime().optional(),
  updatedAt: z.string().datetime().optional(),
});

// =============================================================================
// DOMAIN
// =============================================================================

export const DomainSchema = BaseNodeSchema.extend({
  /** Examples: "itsm", "knowledge-graphs", "systems-biology" */
  slug: z.string().regex(/^[a-z0-9-]+$/).describe('URL-safe identifier'),
  /** High-level category for grouping */
  category: z.enum([
    'enterprise',
    'scientific',
    'social',
    'infrastructure',
    'creative',
    'other'
  ]).optional(),
  /** Example use cases in this domain */
  useCases: z.array(z.string()).optional(),
});

export type Domain = z.infer<typeof DomainSchema>;

// =============================================================================
// SUBDOMAIN
// =============================================================================

export const SubdomainSchema = BaseNodeSchema.extend({
  /** Examples: "incident-response", "entity-resolution" */
  slug: z.string().regex(/^[a-z0-9-]+$/).describe('URL-safe identifier'),
  /** Example use cases in this subdomain */
  useCases: z.array(z.string()).optional(),
});

export type Subdomain = z.infer<typeof SubdomainSchema>;

// =============================================================================
// LAYOUT
// =============================================================================

export const LayoutSchema = BaseNodeSchema.extend({
  /** Algorithm family */
  family: z.enum([
    'force-directed',
    'hierarchical',
    'geometric',
    'constrained',
    'geographic',
    'interactive'
  ]),
  /** Whether it supports compound/nested nodes */
  supportsCompound: z.boolean().default(false),
  /** Whether edges have direction significance */
  supportsDirected: z.boolean().default(true),
  /** Cognitive affordance - what mental model it supports */
  cognitiveAffordance: z.string().describe('What reasoning this layout enables'),
  /** Typical graph size this layout handles well */
  scaleRange: z.object({
    minNodes: z.number().int().min(1).optional(),
    maxNodes: z.number().int().optional(),
  }).optional(),
  /** Cytoscape.js layout name (if applicable) */
  cytoscapeName: z.string().optional(),
});

export type Layout = z.infer<typeof LayoutSchema>;

// =============================================================================
// REASONING TASK
// =============================================================================

export const ReasoningTaskSchema = BaseNodeSchema.extend({
  /** The question this task answers */
  coreQuestion: z.string().describe('The fundamental question this task answers'),
  /** Action verbs associated with this task */
  verbs: z.array(z.string()).describe('Actions: analyze, trace, discover, etc.'),
  /** Output type expected */
  outputType: z.enum([
    'path',
    'cluster',
    'ranking',
    'subgraph',
    'metric',
    'explanation',
    'decision'
  ]),
  /** Cognitive load level */
  complexity: z.enum(['low', 'medium', 'high']).optional(),
});

export type ReasoningTask = z.infer<typeof ReasoningTaskSchema>;

// =============================================================================
// GRAPH PATTERN
// =============================================================================

export const GraphPatternSchema = BaseNodeSchema.extend({
  /** Formal graph theory classification */
  topology: z.enum([
    'tree',
    'dag',
    'cyclic',
    'bipartite',
    'hierarchical',
    'mesh',
    'star',
    'chain',
    'dense',
    'sparse'
  ]),
  /** Whether edges have direction */
  directed: z.boolean(),
  /** Whether it contains compound/nested nodes */
  compound: z.boolean().default(false),
  /** Typical edge-to-node ratio descriptor */
  density: z.enum(['sparse', 'moderate', 'dense']).optional(),
  /** Examples of this pattern in the real world */
  realWorldExamples: z.array(z.string()).optional(),
});

export type GraphPattern = z.infer<typeof GraphPatternSchema>;

// =============================================================================
// CONSTRAINT
// =============================================================================

export const ConstraintSchema = BaseNodeSchema.extend({
  /** Type of constraint */
  constraintType: z.enum([
    'structural',    // e.g., must be acyclic
    'semantic',      // e.g., edges must represent causality
    'visual',        // e.g., no edge crossings
    'performance',   // e.g., max 1000 nodes
    'data-quality'   // e.g., all nodes must have labels
  ]),
  /** Formal rule expression */
  rule: z.string().describe('The constraint rule in plain language'),
  /** How critical is this constraint */
  severity: z.enum(['required', 'recommended', 'optional']),
  /** What happens if violated - short description */
  violationEffect: z.string().optional(),
});

export type Constraint = z.infer<typeof ConstraintSchema>;

// =============================================================================
// FAILURE MODE
// =============================================================================

export const FailureModeSchema = BaseNodeSchema.extend({
  /** What goes wrong */
  symptom: z.string().describe('Observable symptom when this failure occurs'),
  /** Root cause category */
  causeCategory: z.enum([
    'layout-mismatch',
    'scale-exceeded',
    'topology-violation',
    'cognitive-overload',
    'data-quality',
    'interaction-conflict'
  ]),
  /** Impact on the user's ability to reason */
  cognitiveImpact: z.string().describe('How this failure affects understanding'),
  /** Mitigation strategies */
  mitigations: z.array(z.string()).optional(),
});

export type FailureMode = z.infer<typeof FailureModeSchema>;

// =============================================================================
// EXAMPLE GRAPH
// =============================================================================

export const ExampleGraphSchema = BaseNodeSchema.extend({
  /** Small serialized example (adjacency list or similar) */
  structure: z.object({
    nodes: z.array(z.object({
      id: z.string(),
      label: z.string().optional(),
      parent: z.string().optional(), // for compound graphs
    })),
    edges: z.array(z.object({
      source: z.string(),
      target: z.string(),
      label: z.string().optional(),
    })),
  }),
  /** Why this example is illustrative */
  illustrationPurpose: z.string(),
  /** Recommended layout to view this example */
  recommendedLayout: z.string().optional(),
});

export type ExampleGraph = z.infer<typeof ExampleGraphSchema>;

// =============================================================================
// GRAPH GALLERY ITEMS
// =============================================================================

export const GalleryItemSchema = BaseNodeSchema.extend({
  impliedMeaning: z.string().describe('Implied meaning or narrative'),
  recommendedDomains: z.array(z.string()).optional(),
  utility: z.string().optional(),
  intuitiveCapability: z.string().optional(),
});

export type GalleryItem = z.infer<typeof GalleryItemSchema>;

export const DomainExampleSchema = GalleryItemSchema.extend({});
export type DomainExample = z.infer<typeof DomainExampleSchema>;

export const SemanticGraphSchema = GalleryItemSchema.extend({});
export type SemanticGraph = z.infer<typeof SemanticGraphSchema>;

export const StylingSchema = GalleryItemSchema.extend({});
export type Styling = z.infer<typeof StylingSchema>;

export const InteractionExtensionSchema = GalleryItemSchema.extend({});
export type InteractionExtension = z.infer<typeof InteractionExtensionSchema>;

export const LayoutExampleSchema = GalleryItemSchema.extend({});
export type LayoutExample = z.infer<typeof LayoutExampleSchema>;

export const AlgorithmVisualizationSchema = GalleryItemSchema.extend({});
export type AlgorithmVisualization = z.infer<typeof AlgorithmVisualizationSchema>;

export const StructureSchema = GalleryItemSchema.extend({});
export type Structure = z.infer<typeof StructureSchema>;

export const IntegrationSchema = GalleryItemSchema.extend({});
export type Integration = z.infer<typeof IntegrationSchema>;

// =============================================================================
// UNION TYPE FOR ALL NODES
// =============================================================================

export type GraphmasterNode = 
  | Domain 
  | Subdomain
  | Layout 
  | ReasoningTask 
  | GraphPattern 
  | Constraint 
  | FailureMode 
  | ExampleGraph
  | GalleryItem
  | DomainExample
  | SemanticGraph
  | Styling
  | InteractionExtension
  | LayoutExample
  | AlgorithmVisualization
  | Structure
  | Integration;

// =============================================================================
// NODE LABELS (for Neo4j)
// =============================================================================

export const NodeLabels = {
  Domain: 'Domain',
  Subdomain: 'Subdomain',
  Layout: 'Layout',
  ReasoningTask: 'ReasoningTask',
  GraphPattern: 'GraphPattern',
  Constraint: 'Constraint',
  FailureMode: 'FailureMode',
  ExampleGraph: 'ExampleGraph',
  GalleryItem: 'GalleryItem',
  DomainExample: 'DomainExample',
  SemanticGraph: 'SemanticGraph',
  Styling: 'Styling',
  InteractionExtension: 'InteractionExtension',
  LayoutExample: 'LayoutExample',
  AlgorithmVisualization: 'AlgorithmVisualization',
  Structure: 'Structure',
  Integration: 'Integration',
} as const;

export type NodeLabel = typeof NodeLabels[keyof typeof NodeLabels];
