import {
  AppError,
  type Db,
  type DbItem,
  type IncrementBelowLimitInput,
  type PutItemInput,
  type QueryInput,
  type QueryResult,
  type TransactWriteInput,
} from "@aidsentry/core";

function itemKey(pk: string, sk: string): string {
  return `${pk}\u0000${sk}`;
}

export class InMemoryDb implements Db {
  private readonly items = new Map<string, DbItem>();

  async get(pk: string, sk: string): Promise<DbItem | null> {
    return this.items.get(itemKey(pk, sk)) ?? null;
  }

  async put(input: PutItemInput): Promise<void> {
    const key = itemKey(input.item.PK, input.item.SK);
    if (input.conditionExpression?.includes("attribute_not_exists") && this.items.has(key)) {
      throw new AppError("CONFLICT", "Item already exists", 409);
    }
    this.items.set(key, structuredClone(input.item));
  }

  async transactWrite(input: TransactWriteInput): Promise<void> {
    for (const put of input.puts) {
      const key = itemKey(put.item.PK, put.item.SK);
      if (put.conditionExpression?.includes("attribute_not_exists") && this.items.has(key)) {
        throw new AppError("CONFLICT", "Item already exists", 409);
      }
    }
    for (const put of input.puts) {
      this.items.set(itemKey(put.item.PK, put.item.SK), structuredClone(put.item));
    }
  }

  /** Synchronous check-and-set, so concurrent callers on one event loop cannot overshoot. */
  async incrementBelowLimit(input: IncrementBelowLimitInput): Promise<boolean> {
    const key = itemKey(input.pk, input.sk);
    const existing = this.items.get(key);
    const count = existing ? Number(existing.count ?? 0) : 0;
    if (count >= input.limit) {
      return false;
    }
    this.items.set(key, {
      ...(existing ?? { PK: input.pk, SK: input.sk }),
      entityType: input.entityType,
      count: count + 1,
      ttl: input.ttl,
    });
    return true;
  }

  async delete(pk: string, sk: string): Promise<void> {
    this.items.delete(itemKey(pk, sk));
  }

  async query(input: QueryInput): Promise<QueryResult> {
    const items = [...this.items.values()]
      .filter((item) => item.PK === input.pk)
      .filter((item) => (input.skBeginsWith ? item.SK.startsWith(input.skBeginsWith) : true))
      .sort((a, b) => a.SK.localeCompare(b.SK));

    return {
      items: (input.limit !== undefined ? items.slice(0, input.limit) : items).map((item) =>
        structuredClone(item),
      ),
    };
  }

  async queryGsi1(input: QueryInput): Promise<QueryResult> {
    const items = [...this.items.values()]
      .filter((item) => item.GSI1PK === input.pk)
      .filter((item) =>
        input.skBeginsWith ? (item.GSI1SK ?? "").startsWith(input.skBeginsWith) : true,
      )
      .sort((a, b) => (a.GSI1SK ?? "").localeCompare(b.GSI1SK ?? ""));

    return {
      items: (input.limit !== undefined ? items.slice(0, input.limit) : items).map((item) =>
        structuredClone(item),
      ),
    };
  }

  clear(): void {
    this.items.clear();
  }

  size(): number {
    return this.items.size;
  }
}
