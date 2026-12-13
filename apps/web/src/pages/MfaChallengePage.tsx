import type { FormEvent } from "react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";

export function MfaChallengePage() {
  const { client, setSession } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!client) return;
    const token = sessionStorage.getItem("aidsentry.challengeToken");
    if (!token) {
      navigate("/sign-in");
      return;
    }
    setPending(true);
    setError(null);
    const form = new FormData(event.currentTarget);
    try {
      const session = await client.confirmMfa(token, String(form.get("code") ?? ""));
      sessionStorage.removeItem("aidsentry.challengeToken");
      setSession(session);
      navigate("/app");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid code");
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="mx-auto max-w-md space-y-6">
      <h1 className="text-3xl">Enter your authentication code</h1>
      <form className="space-y-4" onSubmit={onSubmit}>
        <label className="block space-y-1 text-sm">
          <span>6-digit code</span>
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
          disabled={pending}
          className="rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white"
        >
          {pending ? "Checking…" : "Continue"}
        </button>
      </form>
    </section>
  );
}
