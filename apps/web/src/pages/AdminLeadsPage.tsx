import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
import { Seo } from "../components/Seo";

interface LeadRow {
  leadId: string;
  email: string;
  school: string;
  score: number;
  overallBand: string;
  createdAt: string;
  unsubscribedAt?: string;
}

export function AdminLeadsPage() {
  const { client, session } = useAuth();
  const [leads, setLeads] = useState<LeadRow[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!client || !session) return;
    void (async () => {
      const token = await client.getAccessToken();
      if (!token) return;
      const res = await fetch("/api/admin/leads", {
        headers: { authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const body = (await res.json()) as { error?: { message: string } };
        setError(body.error?.message ?? "Unable to load leads");
        return;
      }
      const body = (await res.json()) as { leads: LeadRow[] };
      setLeads(body.leads);
    })();
  }, [client, session]);

  if (!session) {
    return (
      <div className="mx-auto max-w-3xl px-6 py-12">
        <p>
          <Link to="/sign-in">Sign in</Link> with an allowlisted admin email.
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-6 py-12">
      <Seo title="Admin leads — AidSentry" description="Internal lead list." path="/admin/leads" />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl">Quiz leads</h1>
        <button
          type="button"
          className="rounded-xl border border-[var(--line)] px-4 py-2 text-sm"
          onClick={async () => {
            const token = await client?.getAccessToken();
            if (!token) return;
            const res = await fetch("/api/admin/leads.csv", {
              headers: { authorization: `Bearer ${token}` },
            });
            const blob = await res.blob();
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = "aidsentry-leads.csv";
            a.click();
            URL.revokeObjectURL(url);
          }}
        >
          Export CSV
        </button>
      </div>
      {error && <p className="text-[var(--danger)]">{error}</p>}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[40rem] text-left text-sm">
          <thead>
            <tr className="border-b border-[var(--line)]">
              <th className="py-2 pr-3">School</th>
              <th className="py-2 pr-3">Email</th>
              <th className="py-2 pr-3">Score</th>
              <th className="py-2 pr-3">Band</th>
              <th className="py-2 pr-3">Created</th>
            </tr>
          </thead>
          <tbody>
            {leads.map((lead) => (
              <tr key={lead.leadId} className="border-b border-[var(--line)]/60">
                <td className="py-2 pr-3">{lead.school}</td>
                <td className="py-2 pr-3">{lead.email}</td>
                <td className="py-2 pr-3">{lead.score}</td>
                <td className="py-2 pr-3 capitalize">{lead.overallBand}</td>
                <td className="py-2 pr-3">{lead.createdAt}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {leads.length === 0 && !error && <p className="py-6 opacity-70">No leads yet.</p>}
      </div>
    </div>
  );
}
