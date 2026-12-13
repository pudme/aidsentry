export interface RuntimeConfig {
  mode: "local" | "aws";
  apiUrl: string;
  authProvider: "local" | "cognito";
  cognitoUserPoolId: string;
  cognitoClientId: string;
  cognitoDomain: string;
  stripePublishableKey: string;
  appUrl: string;
  brandName: string;
  supportEmail: string;
}

let cached: RuntimeConfig | null = null;

export async function loadConfig(): Promise<RuntimeConfig> {
  if (cached) {
    return cached;
  }
  const response = await fetch("/config.local.json", { cache: "no-store" });
  if (!response.ok) {
    throw new Error("Failed to load runtime config");
  }
  cached = (await response.json()) as RuntimeConfig;
  return cached;
}
