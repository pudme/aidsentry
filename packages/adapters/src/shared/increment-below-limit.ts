import { UpdateCommand, type DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import type { IncrementBelowLimitInput } from "@aidsentry/core";

export function buildIncrementBelowLimitCommand(
  tableName: string,
  input: IncrementBelowLimitInput,
): UpdateCommand {
  return new UpdateCommand({
    TableName: tableName,
    Key: { PK: input.pk, SK: input.sk },
    UpdateExpression: "ADD #count :one SET #ttl = :ttl, #entityType = :entityType",
    ConditionExpression: "attribute_not_exists(#count) OR #count < :limit",
    ExpressionAttributeNames: {
      "#count": "count",
      "#ttl": "ttl",
      "#entityType": "entityType",
    },
    ExpressionAttributeValues: {
      ":one": 1,
      ":limit": input.limit,
      ":ttl": input.ttl,
      ":entityType": input.entityType,
    },
  });
}

export async function incrementBelowLimitWith(
  doc: DynamoDBDocumentClient,
  tableName: string,
  input: IncrementBelowLimitInput,
): Promise<boolean> {
  try {
    await doc.send(buildIncrementBelowLimitCommand(tableName, input));
    return true;
  } catch (error) {
    if (
      error instanceof Error &&
      (error.name === "ConditionalCheckFailedException" ||
        error.message.includes("ConditionalCheckFailed"))
    ) {
      return false;
    }
    throw error;
  }
}
