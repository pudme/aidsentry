import type { FormEvent } from "react";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";

export function SignUpPage() {
  const { client } = useAuth();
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
      const result = await client.signUp({
        email: String(form.get("email") ?? ""),
        password: String(form.get("password") ?? ""),
        name: String(form.get("name") ?? ""),
        orgName: String(form.get("orgName") ?? ""),
      });
      sessionStorage.setItem("aidsentry.setupToken", result.setupToken);
      navigate("/mfa-setup");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign up failed");
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="mx-auto max-w-md space-y-6">
      <h1 className="text-3xl">Create your school account</h1>
      <p className="opacity-80">
        You will be the owner. Multi-factor authentication is required before you can open the app.
      </p>
      <form className="space-y-4" onSubmit={onSubmit}>
        <label className="block space-y-1 text-sm">
          <span>Your name</span>
          <input
            name="name"
            required
            className="w-full rounded-xl border border-[var(--line)] bg-white/70 px-3 py-2"
            autoComplete="name"
          />
        </label>
        <label className="block space-y-1 text-sm">
          <span>School name</span>
          <input
            name="orgName"
            required
            className="w-full rounded-xl border border-[var(--line)] bg-white/70 px-3 py-2"
          />
        </label>
        <label className="block space-y-1 text-sm">
          <span>Work email</span>
          <input
            name="email"
            type="email"
            required
            className="w-full rounded-xl border border-[var(--line)] bg-white/70 px-3 py-2"
            autoComplete="email"
          />
        </label>
        <label className="block space-y-1 text-sm">
          <span>Password (12+ characters)</span>
          <input
            name="password"
            type="password"
            required
            minLength={12}
            className="w-full rounded-xl border border-[var(--line)] bg-white/70 px-3 py-2"
            autoComplete="new-password"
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
          {pending ? "Creating…" : "Continue to MFA setup"}
        </button>
      </form>
      <p className="text-sm opacity-70">
        Already have an account? <Link to="/sign-in">Sign in</Link>
      </p>
    </section>
  );
}
