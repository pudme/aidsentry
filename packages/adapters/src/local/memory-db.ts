import {
  AppError,
  type Db,
  type DbItem,
  type PutItemInput,
  type QueryInput,
  type QueryResult,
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
