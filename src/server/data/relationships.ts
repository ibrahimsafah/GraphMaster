import { runRead } from '../db';
import { mapNode, NodeRecord, uniqueById } from './mappers';

export type RelationshipDirection = 'outgoing' | 'incoming';

interface RelatedNodesQuery {
  sourceLabel: string;
  targetLabel: string;
  relType: string;
  direction: RelationshipDirection;
}

export interface RelatedNodeWithProperties {
  node: NodeRecord;
  properties: Record<string, unknown>;
}

export async function getRelatedNodes(
  query: RelatedNodesQuery,
  sourceIds: string[]
): Promise<Map<string, NodeRecord[]>> {
  if (sourceIds.length === 0) {
    return new Map();
  }

  const arrow = query.direction === 'outgoing' ? `-[:${query.relType}]->` : `<-[:${query.relType}]-`;
  const cypher = `
    MATCH (s:${query.sourceLabel})
    WHERE s.id IN $ids
    OPTIONAL MATCH (s)${arrow}(t:${query.targetLabel})
    RETURN s.id as sourceId, collect(distinct t) as targets
  `;

  const records = await runRead(cypher, { ids: sourceIds }, (record) => {
    return {
      sourceId: record.get('sourceId'),
      targets: record.get('targets') as any[],
    };
  });

  const map = new Map<string, NodeRecord[]>();
  for (const record of records) {
    const targets = (record.targets || [])
      .map((node) => mapNode(node))
      .filter((node): node is NodeRecord => Boolean(node));
    map.set(record.sourceId, uniqueById(targets));
  }

  return map;
}

export async function getRelatedNodesWithProperties(
  query: RelatedNodesQuery,
  sourceIds: string[]
): Promise<Map<string, RelatedNodeWithProperties[]>> {
  if (sourceIds.length === 0) {
    return new Map();
  }

  const arrow =
    query.direction === 'outgoing'
      ? `-[r:${query.relType}]->`
      : `<-[r:${query.relType}]-`;
  const cypher = `
    MATCH (s:${query.sourceLabel})
    WHERE s.id IN $ids
    OPTIONAL MATCH (s)${arrow}(t:${query.targetLabel})
    RETURN s.id as sourceId, collect(distinct { node: t, rel: r }) as targets
  `;

  const records = await runRead(cypher, { ids: sourceIds }, (record) => {
    return {
      sourceId: record.get('sourceId'),
      targets: record.get('targets') as any[],
    };
  });

  const map = new Map<string, RelatedNodeWithProperties[]>();
  for (const record of records) {
    const targets = (record.targets || [])
      .map((entry) => {
        if (!entry || !entry.node) {
          return null;
        }
        const node = mapNode(entry.node);
        if (!node) {
          return null;
        }
        const properties =
          entry.rel && entry.rel.properties ? entry.rel.properties : {};
        return { node, properties };
      })
      .filter(
        (entry): entry is RelatedNodeWithProperties => Boolean(entry)
      );
    map.set(record.sourceId, targets);
  }

  return map;
}

export interface GraphNode {
  id: string;
  name: string;
  label: string;
  kind: string;
}

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  type: string;
}

export interface GraphSnapshot {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

const KIND_PRIORITY = [
  'Domain',
  'GraphPattern',
  'Layout',
  'ReasoningTask',
  'Constraint',
  'FailureMode',
  'Subdomain',
  'GalleryItem',
];

function resolveKind(labels: string[] = []): string {
  for (const kind of KIND_PRIORITY) {
    if (labels.includes(kind)) {
      return kind;
    }
  }
  return labels[0] || 'Node';
}

export async function getGraphSnapshot(domainSlug: string): Promise<GraphSnapshot> {
  const nodesCypher = `
    MATCH (d:Domain {slug: $slug})
    OPTIONAL MATCH (d)-[:HAS_PATTERN]->(p:GraphPattern)
    OPTIONAL MATCH (d)-[:REQUIRES_TASK]->(t:ReasoningTask)
    OPTIONAL MATCH (p)<-[:WORKS_WITH]-(l:Layout)
    OPTIONAL MATCH (t)<-[:SUPPORTS_TASK]-(l2:Layout)
    WITH collect(distinct d)
      + collect(distinct p)
      + collect(distinct t)
      + collect(distinct l)
      + collect(distinct l2) as nodes
    RETURN nodes
  `;

  const edgeCypher = `
    MATCH (d:Domain {slug: $slug})-[r:HAS_PATTERN]->(p:GraphPattern)
    RETURN d.id as source, p.id as target, type(r) as type
    UNION
    MATCH (d:Domain {slug: $slug})-[r:REQUIRES_TASK]->(t:ReasoningTask)
    RETURN d.id as source, t.id as target, type(r) as type
    UNION
    MATCH (d:Domain {slug: $slug})-[:HAS_PATTERN]->(p:GraphPattern)<-[r:WORKS_WITH]-(l:Layout)
    RETURN l.id as source, p.id as target, type(r) as type
    UNION
    MATCH (d:Domain {slug: $slug})-[:REQUIRES_TASK]->(t:ReasoningTask)<-[r:SUPPORTS_TASK]-(l:Layout)
    RETURN l.id as source, t.id as target, type(r) as type
  `;

  const nodeRecords = await runRead(nodesCypher, { slug: domainSlug }, (record) =>
    record.get('nodes')
  );
  const rawNodes = uniqueById<NodeRecord>(
    (nodeRecords[0] || [])
      .map((node: any) => mapNode(node))
      .filter((node: NodeRecord | null): node is NodeRecord => Boolean(node))
  );

  const nodes: GraphNode[] = rawNodes.map((node) => ({
    id: node.id,
    name: node.name,
    label: node.name,
    kind: resolveKind(node.__labels),
  }));

  const edgeRecords = await runRead(edgeCypher, { slug: domainSlug }, (record) => ({
    source: record.get('source'),
    target: record.get('target'),
    type: record.get('type'),
  }));

  const edges: GraphEdge[] = edgeRecords.map((edge) => ({
    id: `${edge.source}-${edge.type}-${edge.target}`,
    source: edge.source,
    target: edge.target,
    type: edge.type,
  }));

  return { nodes, edges };
}

export async function getSubdomainGraphSnapshot(
  subdomainSlug: string
): Promise<GraphSnapshot> {
  const nodesCypher = `
    MATCH (n)
    WHERE n.subdomainSlug = $slug AND NOT n:ExampleGraph
    RETURN collect(distinct n) as nodes
  `;

  const edgeCypher = `
    MATCH (s {subdomainSlug: $slug})-[r]->(t {subdomainSlug: $slug})
    WHERE NOT s:ExampleGraph AND NOT t:ExampleGraph
    RETURN s.id as source, t.id as target, type(r) as type
  `;

  const nodeRecords = await runRead(nodesCypher, { slug: subdomainSlug }, (record) =>
    record.get('nodes')
  );
  const rawNodes = uniqueById<NodeRecord>(
    (nodeRecords[0] || [])
      .map((node: any) => mapNode(node))
      .filter((node: NodeRecord | null): node is NodeRecord => Boolean(node))
  );

  const nodes: GraphNode[] = rawNodes.map((node) => ({
    id: node.id,
    name: node.name,
    label: node.name,
    kind: resolveKind(node.__labels),
  }));

  const edgeRecords = await runRead(edgeCypher, { slug: subdomainSlug }, (record) => ({
    source: record.get('source'),
    target: record.get('target'),
    type: record.get('type'),
  }));

  const edges: GraphEdge[] = edgeRecords.map((edge) => ({
    id: `${edge.source}-${edge.type}-${edge.target}`,
    source: edge.source,
    target: edge.target,
    type: edge.type,
  }));

  return { nodes, edges };
}
