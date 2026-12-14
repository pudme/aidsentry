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
  const paths = ["/config.json", "/config.local.json"];
  let lastError: unknown;
  for (const path of paths) {
    try {
      const response = await fetch(path, { cache: "no-store" });
      if (!response.ok) continue;
      cached = (await response.json()) as RuntimeConfig;
      return cached;
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Failed to load runtime config");
}
