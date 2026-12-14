import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Seo } from "../components/Seo";

type State = "idle" | "busy" | "done" | "error";

/** Confirm-only: loading this page never unsubscribes, so link scanners cannot trigger it. */
export function UnsubscribePage() {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const [state, setState] = useState<State>("idle");
  const [error, setError] = useState("");

  async function confirm() {
    setState("busy");
    setError("");
    try {
      const res = await fetch("/api/public/unsubscribe", {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify({ token }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          error?: { message?: string };
        } | null;
        throw new Error(body?.error?.message ?? "We could not process that link.");
      }
      setState("done");
    } catch (err) {
      setError(err instanceof Error ? err.message : "We could not process that link.");
      setState("error");
    }
  }

  return (
    <div className="mx-auto max-w-xl space-y-6 px-6 py-16">
      <Seo
        title="Unsubscribe — AidSentry"
        description="Stop receiving AidSentry readiness report emails."
        path="/unsubscribe"
      />
      <h1 className="text-4xl">Unsubscribe</h1>
      {!token ? (
        <p role="alert" className="text-lg opacity-85">
          This link is missing its token. Use the unsubscribe link from your most recent AidSentry
          email.
        </p>
      ) : state === "done" ? (
        <p role="status" className="text-lg">
          You are unsubscribed. We will not email this address again.
        </p>
      ) : (
        <>
          <p className="text-lg opacity-85">
            Confirm below and we will stop sending readiness report emails to this address.
          </p>
          <button
            type="button"
            disabled={state === "busy"}
            onClick={() => void confirm()}
            className="rounded-xl bg-[var(--accent)] px-5 py-3 text-sm font-medium text-white disabled:opacity-60"
          >
            {state === "busy" ? "Unsubscribing…" : "Confirm unsubscribe"}
          </button>
          {state === "error" ? (
            <p role="alert" className="text-sm text-red-700">
              {error}
            </p>
          ) : null}
        </>
      )}
    </div>
  );
}
