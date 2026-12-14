import {
  CreateTableCommand,
  DescribeTableCommand,
  DynamoDBClient,
  ResourceInUseException,
  ResourceNotFoundException,
} from "@aws-sdk/client-dynamodb";
import {
  DeleteCommand,
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
  TransactWriteCommand,
} from "@aws-sdk/lib-dynamodb";
import {
  AppError,
  type Db,
  type DbItem,
  type PutItemInput,
  type QueryInput,
  type QueryResult,
  type IncrementBelowLimitInput,
  type TransactWriteInput,
} from "@aidsentry/core";
import { incrementBelowLimitWith } from "../shared/increment-below-limit.js";

export interface LocalDynamoDbOptions {
  tableName: string;
  endpoint: string;
  region?: string;
}

async function ensureTable(client: DynamoDBClient, tableName: string): Promise<void> {
  try {
    await client.send(new DescribeTableCommand({ TableName: tableName }));
    return;
  } catch (error) {
    if (!(error instanceof ResourceNotFoundException)) {
      throw error;
    }
  }

  try {
    await client.send(
      new CreateTableCommand({
        TableName: tableName,
        BillingMode: "PAY_PER_REQUEST",
        AttributeDefinitions: [
          { AttributeName: "PK", AttributeType: "S" },
          { AttributeName: "SK", AttributeType: "S" },
          { AttributeName: "GSI1PK", AttributeType: "S" },
          { AttributeName: "GSI1SK", AttributeType: "S" },
        ],
        KeySchema: [
          { AttributeName: "PK", KeyType: "HASH" },
          { AttributeName: "SK", KeyType: "RANGE" },
        ],
        GlobalSecondaryIndexes: [
          {
            IndexName: "GSI1",
            KeySchema: [
              { AttributeName: "GSI1PK", KeyType: "HASH" },
              { AttributeName: "GSI1SK", KeyType: "RANGE" },
            ],
            Projection: { ProjectionType: "ALL" },
          },
        ],
      }),
    );
  } catch (error) {
    if (!(error instanceof ResourceInUseException)) {
      throw error;
    }
  }
}

export class LocalDynamoDb implements Db {
  private constructor(
    private readonly doc: DynamoDBDocumentClient,
    private readonly tableName: string,
  ) {}

  static async connect(options: LocalDynamoDbOptions): Promise<LocalDynamoDb> {
    const client = new DynamoDBClient({
      region: options.region ?? "us-east-1",
      endpoint: options.endpoint,
      credentials: { accessKeyId: "local", secretAccessKey: "local" },
    });
    await ensureTable(client, options.tableName);
    const doc = DynamoDBDocumentClient.from(client, {
      marshallOptions: { removeUndefinedValues: true },
    });
    return new LocalDynamoDb(doc, options.tableName);
  }

  async get(pk: string, sk: string): Promise<DbItem | null> {
    const result = await this.doc.send(
      new GetCommand({ TableName: this.tableName, Key: { PK: pk, SK: sk } }),
    );
    return (result.Item as DbItem | undefined) ?? null;
  }

  async put(input: PutItemInput): Promise<void> {
    try {
      await this.doc.send(
        new PutCommand({
          TableName: this.tableName,
          Item: input.item,
          ...(input.conditionExpression ? { ConditionExpression: input.conditionExpression } : {}),
        }),
      );
    } catch (error) {
      if (
        error instanceof Error &&
        (error.name === "ConditionalCheckFailedException" ||
          error.message.includes("ConditionalCheckFailed"))
      ) {
        throw new AppError("CONFLICT", "Item already exists", 409);
      }
      throw error;
    }
  }

  async transactWrite(input: TransactWriteInput): Promise<void> {
    try {
      await this.doc.send(
        new TransactWriteCommand({
          TransactItems: input.puts.map((put) => ({
            Put: {
              TableName: this.tableName,
              Item: put.item,
              ...(put.conditionExpression ? { ConditionExpression: put.conditionExpression } : {}),
            },
          })),
        }),
      );
    } catch (error) {
      if (
        error instanceof Error &&
        (error.name === "TransactionCanceledException" ||
          error.name === "ConditionalCheckFailedException" ||
          error.message.includes("ConditionalCheckFailed") ||
          error.message.includes("TransactionCanceled"))
      ) {
        throw new AppError("CONFLICT", "Item already exists", 409);
      }
      throw error;
    }
  }

  async incrementBelowLimit(input: IncrementBelowLimitInput): Promise<boolean> {
    return incrementBelowLimitWith(this.doc, this.tableName, input);
  }

  async delete(pk: string, sk: string): Promise<void> {
    await this.doc.send(new DeleteCommand({ TableName: this.tableName, Key: { PK: pk, SK: sk } }));
  }

  async query(input: QueryInput): Promise<QueryResult> {
    const result = await this.doc.send(
      new QueryCommand({
        TableName: this.tableName,
        KeyConditionExpression: input.skBeginsWith
          ? "PK = :pk AND begins_with(SK, :sk)"
          : "PK = :pk",
        ExpressionAttributeValues: {
          ":pk": input.pk,
          ...(input.skBeginsWith ? { ":sk": input.skBeginsWith } : {}),
        },
        Limit: input.limit,
      }),
    );
    return { items: (result.Items as DbItem[] | undefined) ?? [] };
  }

  async queryGsi1(input: QueryInput): Promise<QueryResult> {
    const result = await this.doc.send(
      new QueryCommand({
        TableName: this.tableName,
        IndexName: "GSI1",
        KeyConditionExpression: input.skBeginsWith
          ? "GSI1PK = :pk AND begins_with(GSI1SK, :sk)"
          : "GSI1PK = :pk",
        ExpressionAttributeValues: {
          ":pk": input.pk,
          ...(input.skBeginsWith ? { ":sk": input.skBeginsWith } : {}),
        },
        Limit: input.limit,
      }),
    );
    return { items: (result.Items as DbItem[] | undefined) ?? [] };
  }
}

export async function tryConnectLocalDynamoDb(
  options: LocalDynamoDbOptions,
): Promise<LocalDynamoDb | null> {
  try {
    const db = await LocalDynamoDb.connect(options);
    await db.query({ pk: "__health__", limit: 1 });
    return db;
  } catch {
    return null;
  }
}
