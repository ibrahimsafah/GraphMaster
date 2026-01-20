/**
 * Graphmaster Subdomain Example Graph Generator
 *
 * Creates 1000-node example graphs per subdomain using Neo4j as source of truth.
 * Run with: npx ts-node src/scripts/create-subdomain-example-graphs.ts
 */

import { closeDriver, getSession, verifyConnection } from './db';

type PropertyMap = Record<string, string | number | boolean>;

interface NodeSpec {
  label: string;
  count: number;
  properties?: (seq: number) => PropertyMap;
}

interface RelSpec {
  type: string;
  from: string;
  to: string;
  perFrom: number;
  offset?: number;
}

interface GraphSpec {
  nodeSpecs: NodeSpec[];
  relSpecs: RelSpec[];
}

interface NodeRecord {
  id: string;
  label: string;
  props: PropertyMap;
}

interface EdgeRecord {
  type: string;
  sourceId: string;
  targetId: string;
  props: PropertyMap;
}

function pick<T>(values: T[], index: number): T {
  return values[index % values.length];
}

function toNumber(value: any): number {
  if (typeof value === 'number') {
    return value;
  }
  if (value && typeof value.toNumber === 'function') {
    return value.toNumber();
  }
  return Number(value);
}

const LABEL_PROPERTIES: Record<string, (seq: number) => PropertyMap> = {
  Incident: (seq) => ({
    severity: pick(['low', 'medium', 'high', 'critical'], seq),
    status: pick(['open', 'triaged', 'mitigating', 'resolved'], seq + 1),
    priority: (seq % 4) + 1,
  }),
  Alert: (seq) => ({
    source: pick(['monitoring', 'logging', 'synthetic', 'user-report'], seq),
    category: pick(['availability', 'latency', 'errors', 'security'], seq + 2),
  }),
  ChangeRequest: (seq) => ({
    status: pick(['draft', 'submitted', 'approved', 'implemented', 'closed'], seq),
    riskLevel: pick(['low', 'medium', 'high'], seq + 1),
  }),
  Service: (seq) => ({
    tier: pick(['tier-0', 'tier-1', 'tier-2', 'tier-3'], seq),
    status: pick(['healthy', 'degraded', 'at-risk'], seq + 2),
  }),
  ConfigurationItem: (seq) => ({
    ciType: pick(['server', 'database', 'network', 'application', 'storage'], seq),
    environment: pick(['prod', 'staging', 'dev'], seq + 1),
  }),
  Engineer: (seq) => ({
    role: pick(['sre', 'dev', 'ops', 'security'], seq),
    onCall: seq % 3 === 0,
  }),
  User: (seq) => ({
    region: pick(['na', 'emea', 'apac', 'latam'], seq),
    status: pick(['active', 'inactive', 'suspended'], seq + 1),
  }),
  Job: (seq) => ({
    status: pick(['queued', 'running', 'passed', 'failed'], seq),
    durationSec: (seq % 600) + 30,
  }),
  Pipeline: (seq) => ({
    trigger: pick(['push', 'schedule', 'manual'], seq),
    status: pick(['active', 'paused'], seq + 1),
  }),
  Asset: (seq) => ({
    criticality: pick(['low', 'medium', 'high'], seq),
    environment: pick(['prod', 'staging', 'dev'], seq + 1),
  }),
  Vulnerability: (seq) => ({
    severity: pick(['low', 'medium', 'high', 'critical'], seq),
    cve: `CVE-2024-${String(seq).padStart(4, '0')}`,
  }),
  Package: (seq) => ({
    status: pick(['created', 'in-transit', 'out-for-delivery', 'delivered'], seq),
  }),
  Route: (seq) => ({
    status: pick(['planned', 'in-progress', 'completed'], seq),
  }),
  Document: (seq) => ({
    docType: pick(['article', 'report', 'ticket', 'memo'], seq),
  }),
  Product: (seq) => ({
    category: pick(['electronics', 'grocery', 'apparel', 'industrial'], seq),
  }),
  Transaction: (seq) => ({
    status: pick(['authorized', 'settled', 'refunded', 'disputed'], seq),
  }),
  Item: (seq) => ({
    category: pick(['movie', 'book', 'product', 'music'], seq),
  }),
  Repository: (seq) => ({
    language: pick(['typescript', 'python', 'go', 'java'], seq),
  }),
};

const SCHEMAS: Record<string, GraphSpec> = {
  'incident-response': {
    nodeSpecs: [
      { label: 'Incident', count: 200 },
      { label: 'Alert', count: 200 },
      { label: 'Service', count: 120 },
      { label: 'ConfigurationItem', count: 300 },
      { label: 'ResolverGroup', count: 30 },
      { label: 'Engineer', count: 100 },
      { label: 'Runbook', count: 50 },
    ],
    relSpecs: [
      { type: 'DETECTS', from: 'Alert', to: 'Incident', perFrom: 1 },
      { type: 'AFFECTS', from: 'Incident', to: 'Service', perFrom: 1 },
      { type: 'DEPENDS_ON', from: 'Service', to: 'ConfigurationItem', perFrom: 2 },
      { type: 'ASSIGNED_TO', from: 'Incident', to: 'ResolverGroup', perFrom: 1 },
      { type: 'MEMBER_OF', from: 'Engineer', to: 'ResolverGroup', perFrom: 1 },
      { type: 'USES', from: 'Incident', to: 'Runbook', perFrom: 1 },
    ],
  },
  'change-management': {
    nodeSpecs: [
      { label: 'ChangeRequest', count: 220 },
      { label: 'Service', count: 120 },
      { label: 'ConfigurationItem', count: 280 },
      { label: 'CAB', count: 20 },
      { label: 'Approval', count: 120 },
      { label: 'Engineer', count: 160 },
      { label: 'Release', count: 80 },
    ],
    relSpecs: [
      { type: 'AFFECTS', from: 'ChangeRequest', to: 'Service', perFrom: 1 },
      { type: 'DEPENDS_ON', from: 'Service', to: 'ConfigurationItem', perFrom: 2 },
      { type: 'REQUIRES', from: 'ChangeRequest', to: 'Approval', perFrom: 1 },
      { type: 'GRANTED_BY', from: 'Approval', to: 'Engineer', perFrom: 1 },
      { type: 'MEMBER_OF', from: 'Engineer', to: 'CAB', perFrom: 1 },
      { type: 'IN_RELEASE', from: 'ChangeRequest', to: 'Release', perFrom: 1 },
      { type: 'DEPLOYS', from: 'Release', to: 'Service', perFrom: 2 },
    ],
  },
  'service-dependency-mapping': {
    nodeSpecs: [
      { label: 'BusinessService', count: 80 },
      { label: 'TechnicalService', count: 160 },
      { label: 'Application', count: 200 },
      { label: 'Server', count: 240 },
      { label: 'Database', count: 140 },
      { label: 'NetworkDevice', count: 120 },
      { label: 'API', count: 60 },
    ],
    relSpecs: [
      { type: 'USES', from: 'BusinessService', to: 'TechnicalService', perFrom: 2 },
      { type: 'IMPLEMENTED_BY', from: 'TechnicalService', to: 'Application', perFrom: 1 },
      { type: 'DEPENDS_ON', from: 'Application', to: 'Database', perFrom: 1 },
      { type: 'CALLS', from: 'Application', to: 'API', perFrom: 2 },
      { type: 'RUNS_ON', from: 'TechnicalService', to: 'Server', perFrom: 1 },
      { type: 'CONNECTED_TO', from: 'Server', to: 'NetworkDevice', perFrom: 1 },
      { type: 'BACKED_BY', from: 'API', to: 'Application', perFrom: 1 },
    ],
  },
  'entity-resolution': {
    nodeSpecs: [
      { label: 'Entity', count: 250 },
      { label: 'Record', count: 300 },
      { label: 'SourceSystem', count: 50 },
      { label: 'Attribute', count: 200 },
      { label: 'MatchRule', count: 50 },
      { label: 'Cluster', count: 150 },
    ],
    relSpecs: [
      { type: 'FROM', from: 'Record', to: 'SourceSystem', perFrom: 1 },
      { type: 'HAS_ATTRIBUTE', from: 'Record', to: 'Attribute', perFrom: 2 },
      { type: 'RESOLVES_TO', from: 'Record', to: 'Entity', perFrom: 1 },
      { type: 'COMPARES', from: 'MatchRule', to: 'Attribute', perFrom: 2 },
      { type: 'IN_CLUSTER', from: 'Entity', to: 'Cluster', perFrom: 1 },
    ],
  },
  'ontology-management': {
    nodeSpecs: [
      { label: 'Ontology', count: 20 },
      { label: 'Class', count: 200 },
      { label: 'Property', count: 200 },
      { label: 'Concept', count: 300 },
      { label: 'Term', count: 180 },
      { label: 'Version', count: 100 },
    ],
    relSpecs: [
      { type: 'DEFINES', from: 'Ontology', to: 'Class', perFrom: 10 },
      { type: 'SUBCLASS_OF', from: 'Class', to: 'Class', perFrom: 1, offset: 1 },
      { type: 'HAS_PROPERTY', from: 'Class', to: 'Property', perFrom: 1 },
      { type: 'INSTANCE_OF', from: 'Concept', to: 'Class', perFrom: 1 },
      { type: 'LABELS', from: 'Term', to: 'Concept', perFrom: 1 },
      { type: 'HAS_VERSION', from: 'Ontology', to: 'Version', perFrom: 5 },
      { type: 'PRECEDES', from: 'Version', to: 'Version', perFrom: 1, offset: 1 },
    ],
  },
  'semantic-search': {
    nodeSpecs: [
      { label: 'Document', count: 300 },
      { label: 'Entity', count: 250 },
      { label: 'Concept', count: 150 },
      { label: 'Query', count: 120 },
      { label: 'Embedding', count: 80 },
      { label: 'Topic', count: 100 },
    ],
    relSpecs: [
      { type: 'MENTIONS', from: 'Document', to: 'Entity', perFrom: 2 },
      { type: 'LINKED_TO', from: 'Entity', to: 'Concept', perFrom: 1 },
      { type: 'TAGGED_WITH', from: 'Document', to: 'Topic', perFrom: 1 },
      { type: 'RETRIEVES', from: 'Query', to: 'Document', perFrom: 3 },
      { type: 'HAS_EMBEDDING', from: 'Document', to: 'Embedding', perFrom: 1 },
      { type: 'EXPANDS_WITH', from: 'Query', to: 'Concept', perFrom: 1 },
    ],
  },
  'gene-regulatory-networks': {
    nodeSpecs: [
      { label: 'Gene', count: 350 },
      { label: 'TranscriptionFactor', count: 120 },
      { label: 'Protein', count: 180 },
      { label: 'RegulatoryElement', count: 100 },
      { label: 'Pathway', count: 80 },
      { label: 'Condition', count: 70 },
      { label: 'Experiment', count: 100 },
    ],
    relSpecs: [
      { type: 'REGULATES', from: 'TranscriptionFactor', to: 'Gene', perFrom: 2 },
      { type: 'CONTROLS', from: 'RegulatoryElement', to: 'Gene', perFrom: 2 },
      { type: 'EXPRESSES', from: 'Gene', to: 'Protein', perFrom: 1 },
      { type: 'PARTICIPATES_IN', from: 'Protein', to: 'Pathway', perFrom: 1 },
      { type: 'OBSERVED_UNDER', from: 'Experiment', to: 'Condition', perFrom: 1 },
      { type: 'MEASURES', from: 'Experiment', to: 'Gene', perFrom: 3 },
    ],
  },
  'protein-protein-interactions': {
    nodeSpecs: [
      { label: 'Protein', count: 400 },
      { label: 'Complex', count: 120 },
      { label: 'Interaction', count: 200 },
      { label: 'Domain', count: 100 },
      { label: 'Experiment', count: 120 },
      { label: 'Organism', count: 60 },
    ],
    relSpecs: [
      { type: 'INVOLVES', from: 'Interaction', to: 'Protein', perFrom: 2 },
      { type: 'COMPOSED_OF', from: 'Complex', to: 'Protein', perFrom: 3 },
      { type: 'HAS_DOMAIN', from: 'Protein', to: 'Domain', perFrom: 1 },
      { type: 'SUPPORTED_BY', from: 'Interaction', to: 'Experiment', perFrom: 1 },
      { type: 'FROM', from: 'Protein', to: 'Organism', perFrom: 1 },
    ],
  },
  'metabolic-pathways': {
    nodeSpecs: [
      { label: 'Metabolite', count: 350 },
      { label: 'Enzyme', count: 150 },
      { label: 'Reaction', count: 200 },
      { label: 'Pathway', count: 80 },
      { label: 'Gene', count: 120 },
      { label: 'Compartment', count: 100 },
    ],
    relSpecs: [
      { type: 'CATALYZES', from: 'Enzyme', to: 'Reaction', perFrom: 1 },
      { type: 'CONSUMES', from: 'Reaction', to: 'Metabolite', perFrom: 2 },
      { type: 'PRODUCES', from: 'Reaction', to: 'Metabolite', perFrom: 1 },
      { type: 'IN_PATHWAY', from: 'Reaction', to: 'Pathway', perFrom: 1 },
      { type: 'ENCODES', from: 'Gene', to: 'Enzyme', perFrom: 1 },
      { type: 'OCCURS_IN', from: 'Reaction', to: 'Compartment', perFrom: 1 },
    ],
  },
  'influence-propagation': {
    nodeSpecs: [
      { label: 'User', count: 500 },
      { label: 'Post', count: 200 },
      { label: 'Topic', count: 100 },
      { label: 'Community', count: 80 },
      { label: 'InfluenceEvent', count: 70 },
      { label: 'Channel', count: 50 },
    ],
    relSpecs: [
      { type: 'FOLLOWS', from: 'User', to: 'User', perFrom: 3, offset: 1 },
      { type: 'CREATED_BY', from: 'Post', to: 'User', perFrom: 1 },
      { type: 'ABOUT', from: 'Post', to: 'Topic', perFrom: 1 },
      { type: 'MEMBER_OF', from: 'User', to: 'Community', perFrom: 1 },
      { type: 'TRIGGERED_BY', from: 'InfluenceEvent', to: 'Post', perFrom: 1 },
      { type: 'AFFECTS', from: 'InfluenceEvent', to: 'User', perFrom: 2 },
      { type: 'PUBLISHED_IN', from: 'Post', to: 'Channel', perFrom: 1 },
    ],
  },
  'community-detection': {
    nodeSpecs: [
      { label: 'User', count: 600 },
      { label: 'Group', count: 120 },
      { label: 'Interaction', count: 120 },
      { label: 'Topic', count: 80 },
      { label: 'Event', count: 80 },
    ],
    relSpecs: [
      { type: 'MEMBER_OF', from: 'User', to: 'Group', perFrom: 1 },
      { type: 'BETWEEN', from: 'Interaction', to: 'User', perFrom: 2 },
      { type: 'INTERESTED_IN', from: 'User', to: 'Topic', perFrom: 1 },
      { type: 'HOSTED_BY', from: 'Event', to: 'Group', perFrom: 1 },
      { type: 'ATTENDED', from: 'User', to: 'Event', perFrom: 1 },
      { type: 'CONNECTED_TO', from: 'User', to: 'User', perFrom: 2, offset: 1 },
    ],
  },
  'trust-reputation': {
    nodeSpecs: [
      { label: 'User', count: 500 },
      { label: 'Review', count: 150 },
      { label: 'Transaction', count: 150 },
      { label: 'Product', count: 100 },
      { label: 'TrustScore', count: 100 },
    ],
    relSpecs: [
      { type: 'TRUSTS', from: 'User', to: 'User', perFrom: 2, offset: 1 },
      { type: 'WRITTEN_BY', from: 'Review', to: 'User', perFrom: 1 },
      { type: 'ABOUT', from: 'Review', to: 'Product', perFrom: 1 },
      { type: 'INVOLVES', from: 'Transaction', to: 'User', perFrom: 2 },
      { type: 'INVOLVES', from: 'Transaction', to: 'Product', perFrom: 1 },
      { type: 'FOR', from: 'TrustScore', to: 'User', perFrom: 1 },
    ],
  },
  'microservices-topology': {
    nodeSpecs: [
      { label: 'Service', count: 250 },
      { label: 'API', count: 150 },
      { label: 'Database', count: 120 },
      { label: 'Queue', count: 80 },
      { label: 'Deployment', count: 150 },
      { label: 'ComputeNode', count: 150 },
      { label: 'Team', count: 100 },
    ],
    relSpecs: [
      { type: 'CALLS', from: 'Service', to: 'Service', perFrom: 2, offset: 1 },
      { type: 'EXPOSES', from: 'Service', to: 'API', perFrom: 1 },
      { type: 'USES', from: 'Service', to: 'Database', perFrom: 1 },
      { type: 'PUBLISHES', from: 'Service', to: 'Queue', perFrom: 1 },
      { type: 'RUNS', from: 'Deployment', to: 'Service', perFrom: 1 },
      { type: 'ON', from: 'Deployment', to: 'ComputeNode', perFrom: 1 },
      { type: 'OWNED_BY', from: 'Service', to: 'Team', perFrom: 1 },
    ],
  },
  'network-segmentation': {
    nodeSpecs: [
      { label: 'NetworkZone', count: 60 },
      { label: 'Subnet', count: 180 },
      { label: 'FirewallRule', count: 200 },
      { label: 'Host', count: 300 },
      { label: 'Switch', count: 120 },
      { label: 'Router', count: 80 },
      { label: 'SecurityGroup', count: 60 },
    ],
    relSpecs: [
      { type: 'CONTAINS', from: 'NetworkZone', to: 'Subnet', perFrom: 3 },
      { type: 'HAS_HOST', from: 'Subnet', to: 'Host', perFrom: 2 },
      { type: 'CONNECTED_TO', from: 'Host', to: 'Switch', perFrom: 1 },
      { type: 'ROUTES_TO', from: 'Switch', to: 'Router', perFrom: 1 },
      { type: 'ASSIGNED_TO', from: 'SecurityGroup', to: 'Subnet', perFrom: 1 },
      { type: 'MEMBER_OF', from: 'Host', to: 'SecurityGroup', perFrom: 1 },
      { type: 'SOURCE_GROUP', from: 'FirewallRule', to: 'SecurityGroup', perFrom: 1 },
      { type: 'TARGET_GROUP', from: 'FirewallRule', to: 'SecurityGroup', perFrom: 1, offset: 1 },
    ],
  },
  'cloud-resource-dependencies': {
    nodeSpecs: [
      { label: 'ComputeInstance', count: 250 },
      { label: 'StorageBucket', count: 120 },
      { label: 'Database', count: 120 },
      { label: 'LoadBalancer', count: 80 },
      { label: 'VPC', count: 60 },
      { label: 'IAMRole', count: 120 },
      { label: 'Function', count: 120 },
      { label: 'Topic', count: 130 },
    ],
    relSpecs: [
      { type: 'IN_VPC', from: 'ComputeInstance', to: 'VPC', perFrom: 1 },
      { type: 'USES_ROLE', from: 'ComputeInstance', to: 'IAMRole', perFrom: 1 },
      { type: 'READS', from: 'ComputeInstance', to: 'StorageBucket', perFrom: 1 },
      { type: 'ROUTES_TO', from: 'LoadBalancer', to: 'ComputeInstance', perFrom: 2 },
      { type: 'IN_VPC', from: 'Database', to: 'VPC', perFrom: 1 },
      { type: 'TRIGGERS', from: 'Function', to: 'Topic', perFrom: 1 },
      { type: 'READS', from: 'Function', to: 'Database', perFrom: 1 },
      { type: 'USES_ROLE', from: 'Function', to: 'IAMRole', perFrom: 1 },
    ],
  },
  'route-optimization': {
    nodeSpecs: [
      { label: 'Depot', count: 60 },
      { label: 'Vehicle', count: 120 },
      { label: 'DeliveryStop', count: 400 },
      { label: 'Route', count: 120 },
      { label: 'RoadSegment', count: 200 },
      { label: 'Constraint', count: 100 },
    ],
    relSpecs: [
      { type: 'STARTS_AT', from: 'Route', to: 'Depot', perFrom: 1 },
      { type: 'ASSIGNED_TO', from: 'Route', to: 'Vehicle', perFrom: 1 },
      { type: 'INCLUDES', from: 'Route', to: 'DeliveryStop', perFrom: 3 },
      { type: 'LOCATED_ON', from: 'DeliveryStop', to: 'RoadSegment', perFrom: 1 },
      { type: 'CONNECTS', from: 'RoadSegment', to: 'RoadSegment', perFrom: 1, offset: 1 },
      { type: 'APPLIES_TO', from: 'Constraint', to: 'Route', perFrom: 1 },
    ],
  },
  'supply-chain-dependencies': {
    nodeSpecs: [
      { label: 'Supplier', count: 200 },
      { label: 'Manufacturer', count: 120 },
      { label: 'Distributor', count: 100 },
      { label: 'Retailer', count: 80 },
      { label: 'Product', count: 200 },
      { label: 'Shipment', count: 200 },
      { label: 'Warehouse', count: 100 },
    ],
    relSpecs: [
      { type: 'SUPPLIES', from: 'Supplier', to: 'Product', perFrom: 1 },
      { type: 'PRODUCES', from: 'Manufacturer', to: 'Product', perFrom: 1 },
      { type: 'SHIPS_TO', from: 'Manufacturer', to: 'Distributor', perFrom: 1 },
      { type: 'CONTAINS', from: 'Shipment', to: 'Product', perFrom: 2 },
      { type: 'RECEIVES', from: 'Distributor', to: 'Shipment', perFrom: 1 },
      { type: 'ORDERS', from: 'Retailer', to: 'Product', perFrom: 1 },
      { type: 'STORES', from: 'Warehouse', to: 'Product', perFrom: 2 },
    ],
  },
  'last-mile-delivery': {
    nodeSpecs: [
      { label: 'Hub', count: 80 },
      { label: 'Courier', count: 150 },
      { label: 'Package', count: 400 },
      { label: 'Customer', count: 200 },
      { label: 'DeliveryRoute', count: 80 },
      { label: 'Vehicle', count: 90 },
    ],
    relSpecs: [
      { type: 'STARTS_AT', from: 'DeliveryRoute', to: 'Hub', perFrom: 1 },
      { type: 'ASSIGNED_TO', from: 'DeliveryRoute', to: 'Courier', perFrom: 1 },
      { type: 'DRIVES', from: 'Courier', to: 'Vehicle', perFrom: 1 },
      { type: 'ASSIGNED_TO', from: 'Package', to: 'DeliveryRoute', perFrom: 1 },
      { type: 'DELIVERS', from: 'Courier', to: 'Package', perFrom: 1 },
      { type: 'RECEIVES', from: 'Customer', to: 'Package', perFrom: 1 },
      { type: 'SERVES', from: 'DeliveryRoute', to: 'Customer', perFrom: 2 },
    ],
  },
  'ci-cd-pipelines': {
    nodeSpecs: [
      { label: 'Pipeline', count: 80 },
      { label: 'Stage', count: 200 },
      { label: 'Job', count: 300 },
      { label: 'Artifact', count: 150 },
      { label: 'Environment', count: 120 },
      { label: 'Repository', count: 80 },
      { label: 'Commit', count: 70 },
    ],
    relSpecs: [
      { type: 'HAS_STAGE', from: 'Pipeline', to: 'Stage', perFrom: 3 },
      { type: 'HAS_JOB', from: 'Stage', to: 'Job', perFrom: 2 },
      { type: 'PRODUCES', from: 'Job', to: 'Artifact', perFrom: 1 },
      { type: 'DEPLOYS_TO', from: 'Job', to: 'Environment', perFrom: 1 },
      { type: 'TRIGGERS_ON', from: 'Pipeline', to: 'Commit', perFrom: 1 },
      { type: 'IN', from: 'Commit', to: 'Repository', perFrom: 1 },
      { type: 'STORED_IN', from: 'Artifact', to: 'Repository', perFrom: 1 },
    ],
  },
  'approval-workflows': {
    nodeSpecs: [
      { label: 'Request', count: 300 },
      { label: 'Step', count: 200 },
      { label: 'Approver', count: 120 },
      { label: 'Policy', count: 80 },
      { label: 'Decision', count: 150 },
      { label: 'Escalation', count: 80 },
      { label: 'Team', count: 70 },
    ],
    relSpecs: [
      { type: 'HAS_STEP', from: 'Request', to: 'Step', perFrom: 1 },
      { type: 'REQUIRES', from: 'Step', to: 'Approver', perFrom: 1 },
      { type: 'MEMBER_OF', from: 'Approver', to: 'Team', perFrom: 1 },
      { type: 'GOVERNED_BY', from: 'Step', to: 'Policy', perFrom: 1 },
      { type: 'RECORDED_FOR', from: 'Decision', to: 'Step', perFrom: 1 },
      { type: 'TRIGGERED_BY', from: 'Escalation', to: 'Step', perFrom: 1 },
      { type: 'ESCALATES_TO', from: 'Request', to: 'Team', perFrom: 1 },
    ],
  },
  'state-machines': {
    nodeSpecs: [
      { label: 'Machine', count: 80 },
      { label: 'State', count: 300 },
      { label: 'Transition', count: 200 },
      { label: 'Event', count: 200 },
      { label: 'Guard', count: 120 },
      { label: 'Action', count: 100 },
    ],
    relSpecs: [
      { type: 'HAS_STATE', from: 'Machine', to: 'State', perFrom: 4 },
      { type: 'HAS_TRANSITION', from: 'State', to: 'Transition', perFrom: 1 },
      { type: 'TRIGGERED_BY', from: 'Transition', to: 'Event', perFrom: 1 },
      { type: 'GUARDED_BY', from: 'Transition', to: 'Guard', perFrom: 1 },
      { type: 'EXECUTES', from: 'Transition', to: 'Action', perFrom: 1 },
      { type: 'NEXT', from: 'State', to: 'State', perFrom: 1, offset: 1 },
    ],
  },
  'collaborative-filtering': {
    nodeSpecs: [
      { label: 'User', count: 400 },
      { label: 'Item', count: 300 },
      { label: 'Interaction', count: 200 },
      { label: 'Cluster', count: 60 },
      { label: 'Similarity', count: 40 },
    ],
    relSpecs: [
      { type: 'ACTOR', from: 'Interaction', to: 'User', perFrom: 1 },
      { type: 'TARGET', from: 'Interaction', to: 'Item', perFrom: 1 },
      { type: 'LEFT', from: 'Similarity', to: 'User', perFrom: 1 },
      { type: 'RIGHT', from: 'Similarity', to: 'User', perFrom: 1, offset: 1 },
      { type: 'IN_CLUSTER', from: 'User', to: 'Cluster', perFrom: 1 },
      { type: 'IN_CLUSTER', from: 'Item', to: 'Cluster', perFrom: 1 },
    ],
  },
  'content-based-similarity': {
    nodeSpecs: [
      { label: 'Item', count: 350 },
      { label: 'Attribute', count: 250 },
      { label: 'Profile', count: 150 },
      { label: 'User', count: 150 },
      { label: 'Tag', count: 100 },
    ],
    relSpecs: [
      { type: 'HAS_ATTRIBUTE', from: 'Item', to: 'Attribute', perFrom: 2 },
      { type: 'TAGGED_WITH', from: 'Attribute', to: 'Tag', perFrom: 1 },
      { type: 'HAS_PROFILE', from: 'User', to: 'Profile', perFrom: 1 },
      { type: 'PREFERS', from: 'Profile', to: 'Attribute', perFrom: 2 },
      { type: 'VIEWED', from: 'User', to: 'Item', perFrom: 2 },
      { type: 'SIMILAR_TO', from: 'Item', to: 'Item', perFrom: 1, offset: 1 },
    ],
  },
  'cold-start-onboarding': {
    nodeSpecs: [
      { label: 'NewUser', count: 200 },
      { label: 'SeedItem', count: 250 },
      { label: 'Preference', count: 200 },
      { label: 'SurveyQuestion', count: 150 },
      { label: 'Answer', count: 150 },
      { label: 'Segment', count: 50 },
    ],
    relSpecs: [
      { type: 'ANSWERED', from: 'NewUser', to: 'Answer', perFrom: 1 },
      { type: 'FOR', from: 'Answer', to: 'SurveyQuestion', perFrom: 1 },
      { type: 'INDICATES', from: 'Answer', to: 'Preference', perFrom: 1 },
      { type: 'ASSIGNED_TO', from: 'NewUser', to: 'Segment', perFrom: 1 },
      { type: 'SEEDED_WITH', from: 'Segment', to: 'SeedItem', perFrom: 2 },
      { type: 'RELATES_TO', from: 'Preference', to: 'SeedItem', perFrom: 1 },
    ],
  },
  'attack-path-analysis': {
    nodeSpecs: [
      { label: 'Asset', count: 250 },
      { label: 'Vulnerability', count: 200 },
      { label: 'AttackStep', count: 150 },
      { label: 'Credential', count: 120 },
      { label: 'Privilege', count: 100 },
      { label: 'NetworkSegment', count: 80 },
      { label: 'Control', count: 100 },
    ],
    relSpecs: [
      { type: 'ON', from: 'Vulnerability', to: 'Asset', perFrom: 1 },
      { type: 'EXPLOITS', from: 'AttackStep', to: 'Vulnerability', perFrom: 1 },
      { type: 'TARGETS', from: 'AttackStep', to: 'Asset', perFrom: 1 },
      { type: 'GAINS', from: 'AttackStep', to: 'Credential', perFrom: 1 },
      { type: 'GRANTS', from: 'Credential', to: 'Privilege', perFrom: 1 },
      { type: 'IN_SEGMENT', from: 'Asset', to: 'NetworkSegment', perFrom: 1 },
      { type: 'PROTECTS', from: 'Control', to: 'Asset', perFrom: 1 },
    ],
  },
  'identity-access-control': {
    nodeSpecs: [
      { label: 'User', count: 300 },
      { label: 'Role', count: 200 },
      { label: 'Permission', count: 200 },
      { label: 'Resource', count: 150 },
      { label: 'Policy', count: 100 },
      { label: 'Group', count: 50 },
    ],
    relSpecs: [
      { type: 'MEMBER_OF', from: 'User', to: 'Group', perFrom: 1 },
      { type: 'ASSIGNED', from: 'Group', to: 'Role', perFrom: 1 },
      { type: 'HAS_ROLE', from: 'User', to: 'Role', perFrom: 1 },
      { type: 'GRANTS', from: 'Role', to: 'Permission', perFrom: 2 },
      { type: 'ALLOWS', from: 'Permission', to: 'Resource', perFrom: 1 },
      { type: 'GOVERNS', from: 'Policy', to: 'Role', perFrom: 1 },
    ],
  },
  'vulnerability-exposure': {
    nodeSpecs: [
      { label: 'Asset', count: 300 },
      { label: 'Vulnerability', count: 250 },
      { label: 'Patch', count: 150 },
      { label: 'Scanner', count: 80 },
      { label: 'Finding', count: 120 },
      { label: 'Exposure', count: 100 },
    ],
    relSpecs: [
      { type: 'GENERATED', from: 'Scanner', to: 'Finding', perFrom: 1 },
      { type: 'REPORTS', from: 'Finding', to: 'Vulnerability', perFrom: 1 },
      { type: 'ON', from: 'Vulnerability', to: 'Asset', perFrom: 1 },
      { type: 'REMEDIATES', from: 'Patch', to: 'Vulnerability', perFrom: 1 },
      { type: 'IMPACTS', from: 'Exposure', to: 'Asset', perFrom: 1 },
      { type: 'LEADS_TO', from: 'Finding', to: 'Exposure', perFrom: 1 },
    ],
  },
  'lineage-trees': {
    nodeSpecs: [
      { label: 'Person', count: 600 },
      { label: 'Family', count: 100 },
      { label: 'Marriage', count: 80 },
      { label: 'BirthRecord', count: 100 },
      { label: 'Location', count: 80 },
      { label: 'AncestorLine', count: 40 },
    ],
    relSpecs: [
      { type: 'CHILD_OF', from: 'Person', to: 'Person', perFrom: 1, offset: 1 },
      { type: 'IN_FAMILY', from: 'Person', to: 'Family', perFrom: 1 },
      { type: 'BETWEEN', from: 'Marriage', to: 'Person', perFrom: 2 },
      { type: 'FOR', from: 'BirthRecord', to: 'Person', perFrom: 1 },
      { type: 'BORN_IN', from: 'Person', to: 'Location', perFrom: 1 },
      { type: 'ANCESTOR', from: 'AncestorLine', to: 'Person', perFrom: 2 },
    ],
  },
  'dna-match-networks': {
    nodeSpecs: [
      { label: 'Person', count: 500 },
      { label: 'DNASegment', count: 200 },
      { label: 'Match', count: 120 },
      { label: 'Cluster', count: 80 },
      { label: 'TestKit', count: 100 },
    ],
    relSpecs: [
      { type: 'FOR', from: 'TestKit', to: 'Person', perFrom: 1 },
      { type: 'BETWEEN', from: 'Match', to: 'Person', perFrom: 2 },
      { type: 'SHARES_SEGMENT', from: 'Match', to: 'DNASegment', perFrom: 1 },
      { type: 'IN_CLUSTER', from: 'Match', to: 'Cluster', perFrom: 1 },
      { type: 'IN_CLUSTER', from: 'Person', to: 'Cluster', perFrom: 1 },
    ],
  },
  'migration-timeline-paths': {
    nodeSpecs: [
      { label: 'Person', count: 300 },
      { label: 'Location', count: 250 },
      { label: 'Event', count: 200 },
      { label: 'TravelLeg', count: 150 },
      { label: 'Document', count: 100 },
    ],
    relSpecs: [
      { type: 'PARTICIPATED_IN', from: 'Person', to: 'Event', perFrom: 1 },
      { type: 'OCCURRED_IN', from: 'Event', to: 'Location', perFrom: 1 },
      { type: 'FROM', from: 'TravelLeg', to: 'Location', perFrom: 1 },
      { type: 'TO', from: 'TravelLeg', to: 'Location', perFrom: 1, offset: 1 },
      { type: 'TOOK', from: 'Person', to: 'TravelLeg', perFrom: 1 },
      { type: 'EVIDENCE_FOR', from: 'Document', to: 'Event', perFrom: 1 },
    ],
  },
};

async function fetchSubdomains(): Promise<{ slug: string; name: string; domain: string }[]> {
  const session = getSession();
  try {
    const result = await session.run(`
      MATCH (s:Subdomain)-[:PART_OF]->(d:Domain)
      RETURN s.slug as slug, s.name as name, d.slug as domain
      ORDER BY d.slug, s.slug
    `);
    return result.records.map((record) => ({
      slug: record.get('slug'),
      name: record.get('name'),
      domain: record.get('domain'),
    }));
  } finally {
    await session.close();
  }
}

function buildNodes(
  spec: GraphSpec,
  graphId: string,
  subdomainSlug: string
): Map<string, NodeRecord[]> {
  const nodesByLabel = new Map<string, NodeRecord[]>();

  for (const nodeSpec of spec.nodeSpecs) {
    const nodes: NodeRecord[] = [];
    for (let i = 1; i <= nodeSpec.count; i += 1) {
      const id = `${graphId}:${nodeSpec.label}:${i}`;
      const name = `${nodeSpec.label} ${i}`;
      const baseProps: PropertyMap = {
        id,
        name,
        graphId,
        subdomainSlug,
        seq: i,
      };
      const labelProps = LABEL_PROPERTIES[nodeSpec.label]?.(i) ?? {};
      const customProps = nodeSpec.properties?.(i) ?? {};
      nodes.push({
        id,
        label: nodeSpec.label,
        props: {
          ...baseProps,
          ...labelProps,
          ...customProps,
        },
      });
    }
    nodesByLabel.set(nodeSpec.label, nodes);
  }

  return nodesByLabel;
}

function addModuloEdges(
  edges: EdgeRecord[],
  edgeKeys: Set<string>,
  fromNodes: NodeRecord[],
  toNodes: NodeRecord[],
  type: string,
  perFrom: number,
  offset: number,
  graphId: string,
  subdomainSlug: string
): void {
  if (fromNodes.length === 0 || toNodes.length === 0) {
    return;
  }

  for (let i = 0; i < fromNodes.length; i += 1) {
    for (let step = 0; step < perFrom; step += 1) {
      const targetIndex = (i + offset + step) % toNodes.length;
      const sourceId = fromNodes[i].id;
      const targetId = toNodes[targetIndex].id;
      if (sourceId === targetId) {
        continue;
      }
      const key = `${sourceId}|${type}|${targetId}`;
      if (edgeKeys.has(key)) {
        continue;
      }
      edgeKeys.add(key);
      edges.push({
        type,
        sourceId,
        targetId,
        props: {
          graphId,
          subdomainSlug,
        },
      });
    }
  }
}

function buildEdges(
  spec: GraphSpec,
  nodesByLabel: Map<string, NodeRecord[]>,
  graphId: string,
  subdomainSlug: string
): EdgeRecord[] {
  const edges: EdgeRecord[] = [];
  const edgeKeys = new Set<string>();

  for (const rel of spec.relSpecs) {
    const fromNodes = nodesByLabel.get(rel.from) || [];
    const toNodes = nodesByLabel.get(rel.to) || [];
    const offset = rel.offset ?? (rel.from === rel.to ? 1 : 0);
    addModuloEdges(
      edges,
      edgeKeys,
      fromNodes,
      toNodes,
      rel.type,
      Math.max(1, rel.perFrom),
      offset,
      graphId,
      subdomainSlug
    );
  }

  return edges;
}

async function createGraph(
  graphId: string,
  subdomainSlug: string,
  spec: GraphSpec
): Promise<{ nodeCount: number; edgeCount: number }> {
  const session = getSession();
  try {
    await session.run(
      `
      MATCH (n {graphId: $graphId})
      DETACH DELETE n
      `,
      { graphId }
    );

    const nodesByLabel = buildNodes(spec, graphId, subdomainSlug);
    let nodeCount = 0;
    for (const [label, nodes] of nodesByLabel.entries()) {
      nodeCount += nodes.length;
      if (nodes.length === 0) {
        continue;
      }
      const rows = nodes.map((node) => node.props);
      await session.run(
        `
        UNWIND $rows as row
        CREATE (n:${label})
        SET n = row
        `,
        { rows }
      );
    }

    const edges = buildEdges(spec, nodesByLabel, graphId, subdomainSlug);
    const edgesByType = new Map<string, EdgeRecord[]>();
    for (const edge of edges) {
      if (!edgesByType.has(edge.type)) {
        edgesByType.set(edge.type, []);
      }
      edgesByType.get(edge.type)!.push(edge);
    }

    for (const [type, typedEdges] of edgesByType.entries()) {
      if (typedEdges.length === 0) {
        continue;
      }
      const rows = typedEdges.map((edge) => ({
        sourceId: edge.sourceId,
        targetId: edge.targetId,
        properties: edge.props,
      }));
      await session.run(
        `
        UNWIND $rows as row
        MATCH (s {id: row.sourceId})
        MATCH (t {id: row.targetId})
        CREATE (s)-[r:${type}]->(t)
        SET r = row.properties
        `,
        { rows }
      );
    }

    const countResult = await session.run(
      `
      MATCH (n {graphId: $graphId})
      RETURN count(n) as count
      `,
      { graphId }
    );
    const edgeResult = await session.run(
      `
      MATCH (s {graphId: $graphId})-[r]->(t {graphId: $graphId})
      RETURN count(r) as count
      `,
      { graphId }
    );

    return {
      nodeCount: toNumber(countResult.records[0]?.get('count')),
      edgeCount: toNumber(edgeResult.records[0]?.get('count')),
    };
  } finally {
    await session.close();
  }
}

async function main() {
  console.log('╔════════════════════════════════════════════════════════════╗');
  console.log('║     GRAPHMASTER SUBDOMAIN EXAMPLE GRAPH BUILDER            ║');
  console.log('╚════════════════════════════════════════════════════════════╝');

  const connected = await verifyConnection();
  if (!connected) {
    console.error('Cannot connect to Neo4j');
    process.exit(1);
  }

  const subdomains = await fetchSubdomains();
  const missingSchemas = subdomains.filter((sub) => !SCHEMAS[sub.slug]);
  if (missingSchemas.length > 0) {
    console.warn('\n⚠ Missing schema definitions for:');
    for (const sub of missingSchemas) {
      console.warn(`  - ${sub.slug}`);
    }
  }

  const summaries: Array<{
    slug: string;
    domain: string;
    graphId: string;
    nodeCount: number;
    edgeCount: number;
  }> = [];

  for (const subdomain of subdomains) {
    const spec = SCHEMAS[subdomain.slug];
    if (!spec) {
      continue;
    }

    const graphId = `example-${subdomain.slug}`;
    const { nodeCount, edgeCount } = await createGraph(
      graphId,
      subdomain.slug,
      spec
    );
    summaries.push({
      slug: subdomain.slug,
      domain: subdomain.domain,
      graphId,
      nodeCount,
      edgeCount,
    });
    console.log(
      `✓ ${subdomain.domain}/${subdomain.slug}: ${nodeCount} nodes, ${edgeCount} edges`
    );
  }

  const totalNodes = summaries.reduce((sum, s) => sum + s.nodeCount, 0);
  const totalEdges = summaries.reduce((sum, s) => sum + s.edgeCount, 0);
  console.log(
    `\nCreated ${summaries.length} graphs: ${totalNodes} nodes, ${totalEdges} edges`
  );
}

main()
  .catch((error) => {
    console.error('Error creating example graphs:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDriver();
  });
