import type { FormEvent } from "react";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";

export function MfaSetupPage() {
  const { client, setSession } = useAuth();
  const navigate = useNavigate();
  const [secret, setSecret] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    void (async () => {
      if (!client) return;
      const token = sessionStorage.getItem("aidsentry.setupToken");
      if (!token) {
        navigate("/sign-in");
        return;
      }
      try {
        const result = await client.setupMfa(token);
        setSecret(result.secret);
      } catch (err) {
        setError(err instanceof Error ? err.message : "MFA setup failed");
      }
    })();
  }, [client, navigate]);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!client) return;
    const token = sessionStorage.getItem("aidsentry.setupToken");
    if (!token) return;
    setPending(true);
    setError(null);
    const form = new FormData(event.currentTarget);
    try {
      const session = await client.confirmMfa(token, String(form.get("code") ?? ""));
      sessionStorage.removeItem("aidsentry.setupToken");
      setSession(session);
      navigate("/app");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not confirm MFA");
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="mx-auto max-w-md space-y-6">
      <h1 className="text-3xl">Set up multi-factor authentication</h1>
      <p className="opacity-80">
        In local mode, add this secret to any authenticator app, then enter any 6-digit code to
        finish.
      </p>
      {secret && (
        <p className="mono break-all rounded-xl border border-[var(--line)] bg-white/70 p-3 text-sm">
          {secret}
        </p>
      )}
      <form className="space-y-4" onSubmit={onSubmit}>
        <label className="block space-y-1 text-sm">
          <span>Authentication code</span>
          <input
            name="code"
            inputMode="numeric"
            pattern="\d{6}"
            required
            className="w-full rounded-xl border border-[var(--line)] bg-white/70 px-3 py-2"
            autoComplete="one-time-code"
          />
        </label>
        {error && (
          <p className="text-[var(--danger)]" role="alert">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={pending || !secret}
          className="rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white"
        >
          {pending ? "Confirming…" : "Confirm MFA"}
        </button>
      </form>
    </section>
  );
}
