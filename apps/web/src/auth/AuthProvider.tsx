import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { loadConfig } from "../config";
import { CognitoAuthClient } from "./CognitoAuthClient";
import { LocalAuthClient } from "./LocalAuthClient";
import type { AuthClient, AuthSession } from "./types";

interface AuthContextValue {
  client: AuthClient | null;
  session: AuthSession | null;
  loading: boolean;
  setSession: (session: AuthSession | null) => void;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [client, setClient] = useState<AuthClient | null>(null);
  const [session, setSession] = useState<AuthSession | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = async () => {
    if (!client) {
      setSession(null);
      return;
    }
    setSession(await client.getSession());
  };

  useEffect(() => {
    void (async () => {
      try {
        const cfg = await loadConfig();
        const nextClient =
          cfg.authProvider === "cognito" && cfg.mode === "aws"
            ? new CognitoAuthClient({
                userPoolId: cfg.cognitoUserPoolId,
                clientId: cfg.cognitoClientId,
                domain: cfg.cognitoDomain,
              })
            : new LocalAuthClient(cfg.apiUrl);
        setClient(nextClient);
        setSession(await nextClient.getSession());
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  return (
    <AuthContext.Provider value={{ client, session, loading, setSession, refresh }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return ctx;
}
