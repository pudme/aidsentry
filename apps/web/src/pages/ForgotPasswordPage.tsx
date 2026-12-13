import type { FormEvent } from "react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";

export function ForgotPasswordPage() {
  const { client } = useAuth();
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function onRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!client) return;
    setError(null);
    const form = new FormData(event.currentTarget);
    try {
      await client.forgotPassword(String(form.get("email") ?? ""));
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed");
    }
  }

  async function onConfirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!client) return;
    setError(null);
    const form = new FormData(event.currentTarget);
    try {
      await client.confirmForgotPassword({
        email: String(form.get("email") ?? ""),
        code: String(form.get("code") ?? ""),
        newPassword: String(form.get("newPassword") ?? ""),
      });
      setMessage("Password updated. You can sign in.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Reset failed");
    }
  }

  return (
    <section className="mx-auto max-w-md space-y-6">
      <h1 className="text-3xl">Reset password</h1>
      {!sent ? (
        <form className="space-y-4" onSubmit={onRequest}>
          <label className="block space-y-1 text-sm">
            <span>Email</span>
            <input
              name="email"
              type="email"
              required
              className="w-full rounded-xl border border-[var(--line)] bg-white/70 px-3 py-2"
            />
          </label>
          <button
            type="submit"
            className="rounded-xl bg-[var(--accent)] px-4 py-2 text-sm text-white"
          >
            Send reset code
          </button>
        </form>
      ) : (
        <form className="space-y-4" onSubmit={onConfirm}>
          <label className="block space-y-1 text-sm">
            <span>Email</span>
            <input
              name="email"
              type="email"
              required
              className="w-full rounded-xl border border-[var(--line)] bg-white/70 px-3 py-2"
            />
          </label>
          <label className="block space-y-1 text-sm">
            <span>Code</span>
            <input
              name="code"
              required
              className="w-full rounded-xl border border-[var(--line)] bg-white/70 px-3 py-2"
            />
          </label>
          <label className="block space-y-1 text-sm">
            <span>New password</span>
            <input
              name="newPassword"
              type="password"
              minLength={12}
              required
              className="w-full rounded-xl border border-[var(--line)] bg-white/70 px-3 py-2"
            />
          </label>
          <button
            type="submit"
            className="rounded-xl bg-[var(--accent)] px-4 py-2 text-sm text-white"
          >
            Update password
          </button>
        </form>
      )}
      {error && (
        <p className="text-[var(--danger)]" role="alert">
          {error}
        </p>
      )}
      {message && <p role="status">{message}</p>}
      <p className="text-sm opacity-70">
        <Link to="/sign-in">Back to sign in</Link>
      </p>
    </section>
  );
}
