import type { AuthClient, AuthSession, SignInResult } from "./types";

const SESSION_KEY = "aidsentry.local.session";

function readSession(): AuthSession | null {
  const raw = localStorage.getItem(SESSION_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as AuthSession;
  } catch {
    return null;
  }
}

function writeSession(session: AuthSession | null): void {
  if (!session) {
    localStorage.removeItem(SESSION_KEY);
    return;
  }
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export class LocalAuthClient implements AuthClient {
  constructor(private readonly apiBase = "/api") {}

  async signUp(input: {
    email: string;
    password: string;
    name: string;
    orgName: string;
  }): Promise<{ setupToken: string; orgId: string; userId: string }> {
    const res = await fetch(`${this.apiBase}/auth/signup`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    });
    if (!res.ok) {
      throw new Error(await this.errorMessage(res));
    }
    return (await res.json()) as { setupToken: string; orgId: string; userId: string };
  }

  async setupMfa(setupToken: string): Promise<{ secret: string; otpauthUrl: string }> {
    const res = await fetch(`${this.apiBase}/auth/mfa/setup`, {
      method: "POST",
      headers: { authorization: `Bearer ${setupToken}` },
    });
    if (!res.ok) {
      throw new Error(await this.errorMessage(res));
    }
    return (await res.json()) as { secret: string; otpauthUrl: string };
  }

  async confirmMfa(token: string, code: string): Promise<AuthSession> {
    const res = await fetch(`${this.apiBase}/auth/mfa/confirm`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ code }),
    });
    if (!res.ok) {
      throw new Error(await this.errorMessage(res));
    }
    const body = (await res.json()) as { accessToken: string };
    const session: AuthSession = { accessToken: body.accessToken, email: "" };
    writeSession(session);
    return session;
  }

  async signIn(input: { email: string; password: string }): Promise<SignInResult> {
    const res = await fetch(`${this.apiBase}/auth/signin`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    });
    if (!res.ok) {
      throw new Error(await this.errorMessage(res));
    }
    const body = (await res.json()) as
      | { status: "mfa_required"; challengeToken: string }
      | { status: "mfa_setup_required"; setupToken: string }
      | { status: "authenticated"; accessToken: string };
    if (body.status === "authenticated") {
      const session = { accessToken: body.accessToken, email: input.email };
      writeSession(session);
      return { status: "authenticated", session };
    }
    return body;
  }

  async forgotPassword(email: string): Promise<void> {
    const res = await fetch(`${this.apiBase}/auth/forgot-password`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email }),
    });
    if (!res.ok) {
      throw new Error(await this.errorMessage(res));
    }
  }

  async confirmForgotPassword(input: {
    email: string;
    code: string;
    newPassword: string;
  }): Promise<void> {
    const res = await fetch(`${this.apiBase}/auth/forgot-password/confirm`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    });
    if (!res.ok) {
      throw new Error(await this.errorMessage(res));
    }
  }

  async signOut(): Promise<void> {
    writeSession(null);
  }

  async getSession(): Promise<AuthSession | null> {
    return readSession();
  }

  async getAccessToken(): Promise<string | null> {
    return readSession()?.accessToken ?? null;
  }

  private async errorMessage(res: Response): Promise<string> {
    try {
      const body = (await res.json()) as { error?: { message?: string } };
      return body.error?.message ?? `Request failed (${String(res.status)})`;
    } catch {
      return `Request failed (${String(res.status)})`;
    }
  }
}
