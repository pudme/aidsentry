import { GetParameterCommand, SSMClient } from "@aws-sdk/client-ssm";

export interface ColdStartConfig {
  appUrl: string;
  fromEmail: string;
  supportEmail: string;
  unsubscribeSigningSecret?: string;
}

export interface LoadColdStartConfigInput {
  appUrlParam: string;
  fromEmailParam: string;
  supportEmailParam: string;
  unsubscribeSigningSecretParam?: string;
  region?: string;
  client?: SSMClient;
}

let cached: ColdStartConfig | undefined;

export function clearColdStartConfigCache(): void {
  cached = undefined;
}

/**
 * Reads SSM String parameters once per Lambda cold start.
 * Throws if any required parameter is missing or empty.
 */
export async function loadColdStartConfig(
  input: LoadColdStartConfigInput,
): Promise<ColdStartConfig> {
  if (cached) {
    return cached;
  }

  const client =
    input.client ??
    new SSMClient({ region: input.region ?? process.env.AWS_REGION ?? "us-east-1" });

  async function getRequired(name: string): Promise<string> {
    const result = await client.send(
      new GetParameterCommand({
        Name: name,
        WithDecryption: true,
      }),
    );
    const value = result.Parameter?.Value?.trim();
    if (!value || value === "unset") {
      throw new Error(`SSM parameter ${name} is missing or unset`);
    }
    return value;
  }

  cached = {
    appUrl: await getRequired(input.appUrlParam),
    fromEmail: await getRequired(input.fromEmailParam),
    supportEmail: await getRequired(input.supportEmailParam),
    ...(input.unsubscribeSigningSecretParam
      ? {
          unsubscribeSigningSecret: await getRequired(input.unsubscribeSigningSecretParam),
        }
      : {}),
  };
  return cached;
}
