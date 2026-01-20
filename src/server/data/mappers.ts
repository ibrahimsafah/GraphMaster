import { Node } from 'neo4j-driver';

export interface NodeRecord {
  id: string;
  name: string;
  description?: string;
  __labels: string[];
  [key: string]: any;
}

export function mapNode(node: Node | null | undefined): NodeRecord | null {
  if (!node) {
    return null;
  }

  const properties = node.properties || {};
  const id = properties.id ? String(properties.id) : '';
  const name = properties.name ? String(properties.name) : '';
  return {
    ...(properties as Record<string, any>),
    id,
    name,
    __labels: node.labels || [],
  };
}

export function uniqueById<T extends { id: string }>(items: T[]): T[] {
  const seen = new Set<string>();
  const result: T[] = [];
  for (const item of items) {
    if (!item || !item.id || seen.has(item.id)) {
      continue;
    }
    seen.add(item.id);
    result.push(item);
  }
  return result;
}
