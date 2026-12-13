import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { loadConfig } from "../config";

interface OutboxEmail {
  messageId: string;
  to: string;
  subject: string;
  text: string;
  from?: string;
  createdAt: string;
}

async function fetchOutbox(): Promise<OutboxEmail[]> {
  const response = await fetch("/api/dev/outbox");
  if (!response.ok) {
    throw new Error(`Outbox request failed (${String(response.status)})`);
  }
  const body = (await response.json()) as { emails: OutboxEmail[] };
  return body.emails;
}

async function sendSample(): Promise<void> {
  const response = await fetch("/api/dev/outbox/sample", { method: "POST" });
  if (!response.ok) {
    throw new Error(`Sample send failed (${String(response.status)})`);
  }
}

export function DevOutboxPage() {
  const queryClient = useQueryClient();
  const [localMode, setLocalMode] = useState<boolean | null>(null);

  useEffect(() => {
    void loadConfig().then((cfg) => setLocalMode(cfg.mode === "local"));
  }, []);

  const outbox = useQuery({
    queryKey: ["outbox"],
    queryFn: fetchOutbox,
    enabled: localMode === true,
  });

  const sample = useMutation({
    mutationFn: sendSample,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["outbox"] });
    },
  });

  if (localMode === false) {
    return (
      <section>
        <h1 className="text-3xl">Dev outbox</h1>
        <p className="mt-3">
          The email outbox is only available when AidSentry runs in local mode.
        </p>
      </section>
    );
  }

  return (
    <section className="space-y-6">
      <div className="space-y-2">
        <h1 className="text-3xl">Dev outbox</h1>
        <p className="max-w-2xl opacity-80">
          Local mode writes transactional email JSON files under{" "}
          <code className="mono">.local/outbox/</code>. Nothing is sent over the network.
        </p>
      </div>

      <button
        type="button"
        onClick={() => sample.mutate()}
        className="rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white"
      >
        {sample.isPending ? "Writing sample…" : "Write sample email"}
      </button>

      {outbox.isLoading && <p className="mono text-sm">Loading outbox…</p>}
      {outbox.isError && (
        <p className="text-[var(--danger)]" role="alert">
          Could not load the outbox. Is the local API running?
        </p>
      )}
      {outbox.data && outbox.data.length === 0 && (
        <p className="opacity-70">
          No emails yet. Write a sample or run <code className="mono">pnpm seed</code>.
        </p>
      )}
      {outbox.data && outbox.data.length > 0 && (
        <ul className="space-y-4">
          {outbox.data.map((email) => (
            <li
              key={email.messageId}
              className="rounded-2xl border border-[var(--line)] bg-[rgba(255,255,255,0.55)] p-5"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-lg font-semibold">{email.subject}</h2>
                <time className="mono text-xs opacity-60">{email.createdAt}</time>
              </div>
              <p className="mt-1 text-sm opacity-70">
                To {email.to}
                {email.from ? ` · From ${email.from}` : ""}
              </p>
              <pre className="mono mt-3 whitespace-pre-wrap text-sm opacity-90">{email.text}</pre>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
