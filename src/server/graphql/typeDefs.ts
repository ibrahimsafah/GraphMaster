export const typeDefs = `#graphql
  scalar DateTime

  interface Node {
    id: ID!
    name: String!
    description: String
    createdAt: DateTime
    updatedAt: DateTime
  }

  enum NodeLabel {
    DOMAIN
    SUBDOMAIN
    LAYOUT
    REASONING_TASK
    GRAPH_PATTERN
    CONSTRAINT
    FAILURE_MODE
    GALLERY_ITEM
  }

  enum DomainCategory {
    ENTERPRISE
    SCIENTIFIC
    SOCIAL
    INFRASTRUCTURE
    CREATIVE
    OTHER
  }

  enum LayoutFamily {
    FORCE_DIRECTED
    HIERARCHICAL
    GEOMETRIC
    CONSTRAINED
    GEOGRAPHIC
    INTERACTIVE
  }

  enum ReasoningTaskOutputType {
    PATH
    CLUSTER
    RANKING
    SUBGRAPH
    METRIC
    EXPLANATION
    DECISION
  }

  enum ReasoningTaskComplexity {
    LOW
    MEDIUM
    HIGH
  }

  enum GraphPatternTopology {
    TREE
    DAG
    CYCLIC
    BIPARTITE
    HIERARCHICAL
    MESH
    STAR
    CHAIN
    DENSE
    SPARSE
  }

  enum GraphPatternDensity {
    SPARSE
    MODERATE
    DENSE
  }

  enum ConstraintType {
    STRUCTURAL
    SEMANTIC
    VISUAL
    PERFORMANCE
    DATA_QUALITY
  }

  enum ConstraintSeverity {
    REQUIRED
    RECOMMENDED
    OPTIONAL
  }

  enum FailureModeCauseCategory {
    LAYOUT_MISMATCH
    SCALE_EXCEEDED
    TOPOLOGY_VIOLATION
    COGNITIVE_OVERLOAD
    DATA_QUALITY
    INTERACTION_CONFLICT
  }

  enum TaskSupportStrength {
    STRONG
    MODERATE
    WEAK
  }

  enum GalleryItemCategory {
    DOMAIN_EXAMPLE
    SEMANTIC_GRAPH
    STYLING
    INTERACTION_EXTENSION
    LAYOUT
    ALGORITHM_VISUALIZATION
    STRUCTURE
    INTEGRATION
  }

  type Domain implements Node {
    id: ID!
    name: String!
    description: String
    createdAt: DateTime
    updatedAt: DateTime
    slug: String!
    category: DomainCategory
    useCases: [String!]
    subdomains: [Subdomain!]!
    patterns: [GraphPattern!]!
    tasks: [ReasoningTask!]!
    recommendedGallery: [GalleryItem!]!
  }

  type Subdomain implements Node {
    id: ID!
    name: String!
    description: String
    createdAt: DateTime
    updatedAt: DateTime
    slug: String!
    useCases: [String!]
    domain: Domain
  }

  type Layout implements Node {
    id: ID!
    name: String!
    description: String
    createdAt: DateTime
    updatedAt: DateTime
    family: LayoutFamily!
    supportsCompound: Boolean!
    supportsDirected: Boolean!
    cognitiveAffordance: String!
    scaleRange: ScaleRange
    cytoscapeName: String
    supportsTasks: [ReasoningTask!]!
    supportsTaskEdges: [TaskSupportEdge!]!
    obscuresTasks: [ReasoningTask!]!
    obscuresTaskEdges: [TaskObscureEdge!]!
    worksWithPatterns: [GraphPattern!]!
    incompatibleWithPatterns: [GraphPattern!]!
    requiresConstraints: [Constraint!]!
    causesFailureModes: [FailureMode!]!
  }

  type TaskSupportEdge {
    task: ReasoningTask!
    strength: TaskSupportStrength
    reason: String
  }

  type TaskObscureEdge {
    task: ReasoningTask!
    reason: String
    workaround: String
  }

  type ReasoningTask implements Node {
    id: ID!
    name: String!
    description: String
    createdAt: DateTime
    updatedAt: DateTime
    coreQuestion: String!
    verbs: [String!]!
    outputType: ReasoningTaskOutputType!
    complexity: ReasoningTaskComplexity
    supportingLayouts: [Layout!]!
    obscuringLayouts: [Layout!]!
    requiredByDomains: [Domain!]!
  }

  type GraphPattern implements Node {
    id: ID!
    name: String!
    description: String
    createdAt: DateTime
    updatedAt: DateTime
    topology: GraphPatternTopology!
    directed: Boolean!
    compound: Boolean!
    density: GraphPatternDensity
    realWorldExamples: [String!]
    constraints: [Constraint!]!
    domains: [Domain!]!
    layouts: [Layout!]!
    causesFailureModes: [FailureMode!]!
  }

  type Constraint implements Node {
    id: ID!
    name: String!
    description: String
    createdAt: DateTime
    updatedAt: DateTime
    constraintType: ConstraintType!
    rule: String!
    severity: ConstraintSeverity!
    violationEffect: String
    patterns: [GraphPattern!]!
    layouts: [Layout!]!
    failureModes: [FailureMode!]!
  }

  type FailureMode implements Node {
    id: ID!
    name: String!
    description: String
    createdAt: DateTime
    updatedAt: DateTime
    symptom: String!
    causeCategory: FailureModeCauseCategory!
    cognitiveImpact: String!
    mitigations: [String!]
    violates: [Constraint!]!
    causedByLayouts: [Layout!]!
    causedByPatterns: [GraphPattern!]!
  }

  type GalleryItem implements Node {
    id: ID!
    name: String!
    description: String
    createdAt: DateTime
    updatedAt: DateTime
    category: GalleryItemCategory!
    impliedMeaning: String!
    recommendedDomains: [String!]
    utility: String
    intuitiveCapability: String
    recommendedForDomains: [Domain!]!
  }

  type ScaleRange {
    minNodes: Int
    maxNodes: Int
  }

  type GraphNode {
    id: ID!
    name: String!
    label: String!
    kind: String!
  }

  type GraphEdge {
    id: ID!
    source: ID!
    target: ID!
    type: String!
  }

  type GraphSnapshot {
    nodes: [GraphNode!]!
    edges: [GraphEdge!]!
  }

  input PaginationInput {
    limit: Int = 50
    offset: Int = 0
  }

  input NodeFilter {
    nameContains: String
  }

  input DomainFilter {
    slug: String
    category: DomainCategory
    nameContains: String
    useCase: String
  }

  input SubdomainFilter {
    slug: String
    nameContains: String
  }

  input LayoutFilter {
    family: LayoutFamily
    supportsCompound: Boolean
    supportsDirected: Boolean
    nameContains: String
  }

  input ReasoningTaskFilter {
    outputType: ReasoningTaskOutputType
    complexity: ReasoningTaskComplexity
    nameContains: String
    verb: String
  }

  input GraphPatternFilter {
    topology: GraphPatternTopology
    density: GraphPatternDensity
    directed: Boolean
    compound: Boolean
    nameContains: String
  }

  input ConstraintFilter {
    constraintType: ConstraintType
    severity: ConstraintSeverity
    nameContains: String
  }

  input FailureModeFilter {
    causeCategory: FailureModeCauseCategory
    nameContains: String
  }

  input GalleryItemFilter {
    category: GalleryItemCategory
    nameContains: String
  }

  type Query {
    node(id: ID!): Node
    nodes(
      labels: [NodeLabel!]
      filter: NodeFilter
      pagination: PaginationInput
    ): [Node!]!
    domains(filter: DomainFilter, pagination: PaginationInput): [Domain!]!
    domain(slug: String!): Domain
    subdomains(filter: SubdomainFilter, pagination: PaginationInput): [Subdomain!]!
    layouts(filter: LayoutFilter, pagination: PaginationInput): [Layout!]!
    reasoningTasks(
      filter: ReasoningTaskFilter
      pagination: PaginationInput
    ): [ReasoningTask!]!
    graphPatterns(
      filter: GraphPatternFilter
      pagination: PaginationInput
    ): [GraphPattern!]!
    constraints(
      filter: ConstraintFilter
      pagination: PaginationInput
    ): [Constraint!]!
    failureModes(
      filter: FailureModeFilter
      pagination: PaginationInput
    ): [FailureMode!]!
    galleryItems(
      filter: GalleryItemFilter
      pagination: PaginationInput
    ): [GalleryItem!]!
    graphSnapshot(domainSlug: String!): GraphSnapshot!
    subdomainGraphSnapshot(subdomainSlug: String!): GraphSnapshot!
  }
`;
