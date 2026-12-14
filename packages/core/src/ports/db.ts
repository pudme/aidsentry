export type DbKey = Record<string, string | number>;

export interface DbItem {
  PK: string;
  SK: string;
  GSI1PK?: string;
  GSI1SK?: string;
  entityType: string;
  orgId?: string;
  [key: string]: unknown;
}

export interface PutItemInput {
  item: DbItem;
  conditionExpression?: string;
}

export interface QueryInput {
  pk: string;
  skBeginsWith?: string;
  limit?: number;
}

export interface QueryResult {
  items: DbItem[];
}

export interface TransactWriteInput {
  puts: PutItemInput[];
}

export interface IncrementBelowLimitInput {
  pk: string;
  sk: string;
  /** Increment only succeeds while the stored count is strictly below this value. */
  limit: number;
  /** Epoch seconds for the DynamoDB TTL attribute. */
  ttl: number;
  entityType: string;
}

export interface Db {
  get(pk: string, sk: string): Promise<DbItem | null>;
  put(input: PutItemInput): Promise<void>;
  delete(pk: string, sk: string): Promise<void>;
  query(input: QueryInput): Promise<QueryResult>;
  queryGsi1(input: QueryInput): Promise<QueryResult>;
  /** Atomic multi-put; fails entirely if any condition fails. */
  transactWrite(input: TransactWriteInput): Promise<void>;
  /**
   * Atomically `count += 1` when `count < limit` (or the item is absent).
   * Returns false, without writing, when the limit is already reached.
   */
  incrementBelowLimit(input: IncrementBelowLimitInput): Promise<boolean>;
}
