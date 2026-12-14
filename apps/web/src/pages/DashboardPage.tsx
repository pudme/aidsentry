import { useQuery } from "@tanstack/react-query";
import { useAuth } from "../auth/AuthProvider";

interface MeResponse {
  org: { name: string; orgId: string };
  user: { name: string; email: string; role: string };
}

export function DashboardPage() {
  const { client } = useAuth();
  const me = useQuery({
    queryKey: ["me"],
    queryFn: async (): Promise<MeResponse> => {
      const token = await client?.getAccessToken();
      const res = await fetch("/api/me", {
        headers: token ? { authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) {
        throw new Error("Could not load your account");
      }
      return (await res.json()) as MeResponse;
    },
  });

  return (
    <section className="space-y-6">
      <h1 className="text-3xl">Dashboard</h1>
      {me.isLoading && <p className="mono text-sm">Loading your school…</p>}
      {me.isError && (
        <p className="text-[var(--danger)]" role="alert">
          {me.error.message}
        </p>
      )}
      {me.data && (
        <>
          <p className="opacity-80">
            Welcome, {me.data.user.name}. You are signed in to <strong>{me.data.org.name}</strong>{" "}
            as {me.data.user.role}.
          </p>
          <div className="rounded-2xl border border-dashed border-[var(--line)] bg-white/40 p-8">
            <h2 className="text-xl font-semibold">No program controls yet</h2>
            <p className="mt-2 max-w-xl opacity-80">
              Your Written Information Security Program questionnaire and control tracker arrive in
              a later phase. For now you can invite teammates and confirm the auth shell works.
            </p>
          </div>
        </>
      )}
    </section>
  );
}
