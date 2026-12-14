import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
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

export interface AwsDynamoDbOptions {
  tableName: string;
  region?: string;
  client?: DynamoDBClient;
}

export class AwsDynamoDb implements Db {
  private readonly doc: DynamoDBDocumentClient;
  private readonly tableName: string;

  constructor(options: AwsDynamoDbOptions) {
    const client = options.client ?? new DynamoDBClient({ region: options.region ?? "us-east-1" });
    this.doc = DynamoDBDocumentClient.from(client, {
      marshallOptions: { removeUndefinedValues: true },
    });
    this.tableName = options.tableName;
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
      if (error instanceof Error && error.name === "ConditionalCheckFailedException") {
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
          error.name === "ConditionalCheckFailedException")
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
