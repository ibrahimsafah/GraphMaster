import { runRead } from '../db';
import { mapNode, NodeRecord } from './mappers';

type SortDirection = 'ASC' | 'DESC';
type OrderField = 'name' | 'createdAt' | 'updatedAt';

export interface ListNodesOptions {
  limit?: number;
  offset?: number;
  orderBy?: OrderField;
  orderDirection?: SortDirection;
  equals?: Record<string, unknown>;
  contains?: Record<string, string>;
  any?: Record<string, string>;
  in?: Record<string, unknown[]>;
  allowedFields?: string[];
}

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 200;
const ORDER_FIELDS: OrderField[] = ['name', 'createdAt', 'updatedAt'];

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function normalizePagination(limit?: number, offset?: number) {
  const normalizedLimit =
    typeof limit === 'number' && Number.isFinite(limit)
      ? clamp(Math.floor(limit), 1, MAX_LIMIT)
      : DEFAULT_LIMIT;
  const normalizedOffset =
    typeof offset === 'number' && Number.isFinite(offset)
      ? Math.max(0, Math.floor(offset))
      : 0;
  return { limit: normalizedLimit, offset: normalizedOffset };
}

function buildConditions(
  alias: string,
  options: ListNodesOptions
): { conditions: string[]; params: Record<string, unknown> } {
  const params: Record<string, unknown> = {};
  const conditions: string[] = [];
  const allowed = new Set(options.allowedFields ?? []);
  const allowAll = allowed.size === 0;

  const includeField = (field: string) => allowAll || allowed.has(field);

  if (options.equals) {
    for (const [field, value] of Object.entries(options.equals)) {
      if (!includeField(field) || value === undefined) {
        continue;
      }
      const param = `eq_${field}`;
      conditions.push(`${alias}.${field} = $${param}`);
      params[param] = value;
    }
  }

  if (options.contains) {
    for (const [field, value] of Object.entries(options.contains)) {
      if (!includeField(field) || !value) {
        continue;
      }
      const param = `contains_${field}`;
      conditions.push(`toLower(${alias}.${field}) CONTAINS $${param}`);
      params[param] = value.toLowerCase();
    }
  }

  if (options.any) {
    for (const [field, value] of Object.entries(options.any)) {
      if (!includeField(field) || !value) {
        continue;
      }
      const param = `any_${field}`;
      conditions.push(`ANY(item IN ${alias}.${field} WHERE item = $${param})`);
      params[param] = value;
    }
  }

  if (options.in) {
    for (const [field, value] of Object.entries(options.in)) {
      if (!includeField(field) || !Array.isArray(value) || value.length === 0) {
        continue;
      }
      const param = `in_${field}`;
      conditions.push(`${alias}.${field} IN $${param}`);
      params[param] = value;
    }
  }

  return { conditions, params };
}

function resolveOrderField(orderBy?: OrderField): OrderField {
  if (orderBy && ORDER_FIELDS.includes(orderBy)) {
    return orderBy;
  }
  return 'name';
}

function resolveOrderDirection(direction?: SortDirection): SortDirection {
  return direction === 'DESC' ? 'DESC' : 'ASC';
}

export async function listNodes(
  label: string,
  options: ListNodesOptions = {}
): Promise<NodeRecord[]> {
  const { limit, offset } = normalizePagination(options.limit, options.offset);
  const { conditions, params } = buildConditions('n', options);
  const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const orderBy = resolveOrderField(options.orderBy);
  const orderDirection = resolveOrderDirection(options.orderDirection);

  const cypher = `
    MATCH (n:${label})
    ${whereClause}
    RETURN n
    ORDER BY n.${orderBy} ${orderDirection}
    SKIP $offset
    LIMIT $limit
  `;

  const records = await runRead(
    cypher,
    { ...params, limit, offset },
    (record) => mapNode(record.get('n'))
  );
  return records.filter((node): node is NodeRecord => Boolean(node));
}

export async function listNodesByLabels(
  labels: string[],
  options: ListNodesOptions = {}
): Promise<NodeRecord[]> {
  if (labels.length === 0) {
    return [];
  }

  const { limit, offset } = normalizePagination(options.limit, options.offset);
  const { conditions, params } = buildConditions('n', options);
  const labelCondition = 'ANY(label IN labels(n) WHERE label IN $labels)';
  const whereConditions = [labelCondition, ...conditions];
  const whereClause = `WHERE ${whereConditions.join(' AND ')}`;
  const orderBy = resolveOrderField(options.orderBy);
  const orderDirection = resolveOrderDirection(options.orderDirection);

  const cypher = `
    MATCH (n)
    ${whereClause}
    RETURN n
    ORDER BY n.${orderBy} ${orderDirection}
    SKIP $offset
    LIMIT $limit
  `;

  const records = await runRead(
    cypher,
    { ...params, labels, limit, offset },
    (record) => mapNode(record.get('n'))
  );
  return records.filter((node): node is NodeRecord => Boolean(node));
}

export async function getNodeById(id: string): Promise<NodeRecord | null> {
  const cypher = `
    MATCH (n {id: $id})
    RETURN n
    LIMIT 1
  `;
  const records = await runRead(
    cypher,
    { id },
    (record) => mapNode(record.get('n'))
  );
  return records[0] || null;
}

export async function getNodeByField(
  label: string,
  field: string,
  value: string
): Promise<NodeRecord | null> {
  const cypher = `
    MATCH (n:${label} {${field}: $value})
    RETURN n
    LIMIT 1
  `;
  const records = await runRead(
    cypher,
    { value },
    (record) => mapNode(record.get('n'))
  );
  return records[0] || null;
}
