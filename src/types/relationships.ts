import { z } from 'zod';

// =============================================================================
// RELATIONSHIP TYPES
// =============================================================================

/**
 * All relationship types in the Graphmaster knowledge graph.
 * 
 * Naming convention: VERB_OBJECT (e.g., HAS_PATTERN, SUPPORTS_TASK)
 * Direction is always from source → target as named.
 */
export const RelationshipTypes = {
  // Domain relationships
  /** Subdomain -[PART_OF]-> Domain (subdomain hierarchy) */
  PART_OF: 'PART_OF',
  
  /** Domain -[HAS_PATTERN]-> GraphPattern */
  HAS_PATTERN: 'HAS_PATTERN',

  /** GalleryItem -[RECOMMENDED_FOR_DOMAIN]-> Domain */
  RECOMMENDED_FOR_DOMAIN: 'RECOMMENDED_FOR_DOMAIN',
  
  // Layout <-> ReasoningTask relationships
  /** Layout -[SUPPORTS_TASK]-> ReasoningTask (layout enables this reasoning) */
  SUPPORTS_TASK: 'SUPPORTS_TASK',
  
  /** Layout -[OBSCURES_TASK]-> ReasoningTask (layout hinders this reasoning) */
  OBSCURES_TASK: 'OBSCURES_TASK',
  
  // Layout <-> GraphPattern relationships
  /** Layout -[WORKS_WITH]-> GraphPattern (layout is suitable for this pattern) */
  WORKS_WITH: 'WORKS_WITH',
  
  /** Layout -[INCOMPATIBLE_WITH]-> GraphPattern (layout fails with this pattern) */
  INCOMPATIBLE_WITH: 'INCOMPATIBLE_WITH',
  
  // Constraint relationships
  /** GraphPattern -[HAS_CONSTRAINT]-> Constraint */
  HAS_CONSTRAINT: 'HAS_CONSTRAINT',
  
  /** Layout -[REQUIRES_CONSTRAINT]-> Constraint */
  REQUIRES_CONSTRAINT: 'REQUIRES_CONSTRAINT',
  
  // FailureMode relationships
  /** FailureMode -[VIOLATES_CONSTRAINT]-> Constraint */
  VIOLATES_CONSTRAINT: 'VIOLATES_CONSTRAINT',
  
  /** Layout -[CAN_CAUSE]-> FailureMode (under certain conditions) */
  CAN_CAUSE: 'CAN_CAUSE',
  
  /** GraphPattern -[CAN_CAUSE]-> FailureMode (when misused) */
  PATTERN_CAN_CAUSE: 'PATTERN_CAN_CAUSE',
  
  // ExampleGraph relationships
  /** ExampleGraph -[ILLUSTRATES]-> GraphPattern */
  ILLUSTRATES: 'ILLUSTRATES',
  
  /** ExampleGraph -[DEMONSTRATES]-> ReasoningTask */
  DEMONSTRATES: 'DEMONSTRATES',
  
  // Domain <-> ReasoningTask
  /** Domain -[REQUIRES_TASK]-> ReasoningTask (this domain commonly needs this task) */
  REQUIRES_TASK: 'REQUIRES_TASK',
  
} as const;

export type RelationshipType = typeof RelationshipTypes[keyof typeof RelationshipTypes];

// =============================================================================
// RELATIONSHIP SCHEMAS (with optional properties)
// =============================================================================

const BaseRelationshipSchema = z.object({
  type: z.string(),
  sourceId: z.string(),
  targetId: z.string(),
  properties: z.record(z.string(), z.unknown()).optional(),
});

/** SUPPORTS_TASK can have a strength/confidence score */
export const SupportsTaskRelSchema = BaseRelationshipSchema.extend({
  type: z.literal(RelationshipTypes.SUPPORTS_TASK),
  properties: z.object({
    strength: z.enum(['strong', 'moderate', 'weak']).optional(),
    reason: z.string().optional(),
  }).optional(),
});

/** OBSCURES_TASK can explain why */
export const ObscuresTaskRelSchema = BaseRelationshipSchema.extend({
  type: z.literal(RelationshipTypes.OBSCURES_TASK),
  properties: z.object({
    reason: z.string().optional(),
    workaround: z.string().optional(),
  }).optional(),
});

/** Generic relationship for simple connections */
export const GenericRelationshipSchema = BaseRelationshipSchema;

export type Relationship = z.infer<typeof BaseRelationshipSchema>;

// =============================================================================
// RELATIONSHIP METADATA (for documentation/UI)
// =============================================================================

export const RelationshipMetadata: Record<RelationshipType, {
  description: string;
  sourceLabel: string;
  targetLabel: string;
  cardinality: 'one-to-one' | 'one-to-many' | 'many-to-one' | 'many-to-many';
}> = {
  PART_OF: {
    description: 'Subdomain belongs to parent domain',
    sourceLabel: 'Subdomain',
    targetLabel: 'Domain',
    cardinality: 'many-to-one',
  },
  HAS_PATTERN: {
    description: 'Domain exhibits this graph pattern',
    sourceLabel: 'Domain',
    targetLabel: 'GraphPattern',
    cardinality: 'many-to-many',
  },
  RECOMMENDED_FOR_DOMAIN: {
    description: 'Gallery item is recommended for this domain',
    sourceLabel: 'GalleryItem',
    targetLabel: 'Domain',
    cardinality: 'many-to-many',
  },
  SUPPORTS_TASK: {
    description: 'Layout enables this reasoning task',
    sourceLabel: 'Layout',
    targetLabel: 'ReasoningTask',
    cardinality: 'many-to-many',
  },
  OBSCURES_TASK: {
    description: 'Layout hinders this reasoning task',
    sourceLabel: 'Layout',
    targetLabel: 'ReasoningTask',
    cardinality: 'many-to-many',
  },
  WORKS_WITH: {
    description: 'Layout is suitable for this graph pattern',
    sourceLabel: 'Layout',
    targetLabel: 'GraphPattern',
    cardinality: 'many-to-many',
  },
  INCOMPATIBLE_WITH: {
    description: 'Layout fails with this graph pattern',
    sourceLabel: 'Layout',
    targetLabel: 'GraphPattern',
    cardinality: 'many-to-many',
  },
  HAS_CONSTRAINT: {
    description: 'Graph pattern has this constraint',
    sourceLabel: 'GraphPattern',
    targetLabel: 'Constraint',
    cardinality: 'many-to-many',
  },
  REQUIRES_CONSTRAINT: {
    description: 'Layout requires this constraint to work well',
    sourceLabel: 'Layout',
    targetLabel: 'Constraint',
    cardinality: 'many-to-many',
  },
  VIOLATES_CONSTRAINT: {
    description: 'Failure mode occurs when this constraint is violated',
    sourceLabel: 'FailureMode',
    targetLabel: 'Constraint',
    cardinality: 'many-to-one',
  },
  CAN_CAUSE: {
    description: 'Layout can cause this failure mode',
    sourceLabel: 'Layout',
    targetLabel: 'FailureMode',
    cardinality: 'many-to-many',
  },
  PATTERN_CAN_CAUSE: {
    description: 'Graph pattern can cause this failure mode when misused',
    sourceLabel: 'GraphPattern',
    targetLabel: 'FailureMode',
    cardinality: 'many-to-many',
  },
  ILLUSTRATES: {
    description: 'Example graph illustrates this pattern',
    sourceLabel: 'ExampleGraph',
    targetLabel: 'GraphPattern',
    cardinality: 'many-to-one',
  },
  DEMONSTRATES: {
    description: 'Example graph demonstrates this reasoning task',
    sourceLabel: 'ExampleGraph',
    targetLabel: 'ReasoningTask',
    cardinality: 'many-to-many',
  },
  REQUIRES_TASK: {
    description: 'Domain commonly requires this reasoning task',
    sourceLabel: 'Domain',
    targetLabel: 'ReasoningTask',
    cardinality: 'many-to-many',
  },
};
