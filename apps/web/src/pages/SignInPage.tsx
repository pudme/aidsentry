import type { FormEvent } from "react";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";

export function SignInPage() {
  const { client, setSession } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!client) return;
    setPending(true);
    setError(null);
    const form = new FormData(event.currentTarget);
    try {
      const result = await client.signIn({
        email: String(form.get("email") ?? ""),
        password: String(form.get("password") ?? ""),
      });
      if (result.status === "authenticated") {
        setSession(result.session);
        navigate("/app");
        return;
      }
      if (result.status === "mfa_setup_required") {
        sessionStorage.setItem("aidsentry.setupToken", result.setupToken);
        navigate("/mfa-setup");
        return;
      }
      sessionStorage.setItem("aidsentry.challengeToken", result.challengeToken);
      navigate("/mfa");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign in failed");
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="mx-auto max-w-md space-y-6">
      <h1 className="text-3xl">Sign in</h1>
      <form className="space-y-4" onSubmit={onSubmit}>
        <label className="block space-y-1 text-sm">
          <span>Email</span>
          <input
            name="email"
            type="email"
            required
            className="w-full rounded-xl border border-[var(--line)] bg-white/70 px-3 py-2"
            autoComplete="email"
          />
        </label>
        <label className="block space-y-1 text-sm">
          <span>Password</span>
          <input
            name="password"
            type="password"
            required
            className="w-full rounded-xl border border-[var(--line)] bg-white/70 px-3 py-2"
            autoComplete="current-password"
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
          {pending ? "Signing in…" : "Sign in"}
        </button>
      </form>
      <p className="text-sm opacity-70">
        <Link to="/forgot-password">Forgot password</Link> ·{" "}
        <Link to="/sign-up">Create account</Link>
      </p>
    </section>
  );
}
