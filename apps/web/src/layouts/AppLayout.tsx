import { Link, Navigate, Outlet } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";

export function AppLayout() {
  const { session, loading, client, setSession } = useAuth();

  if (loading) {
    return <p className="p-10 mono text-sm">Loading…</p>;
  }
  if (!session) {
    return <Navigate to="/sign-in" replace />;
  }

  return (
    <div className="min-h-screen">
      <header className="border-b border-[var(--line)] bg-[rgba(247,243,234,0.85)] backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <Link
            to="/app"
            className="text-xl font-semibold tracking-tight text-[var(--ink)] no-underline"
          >
            AidSentry
          </Link>
          <nav className="flex items-center gap-4 text-sm">
            <Link to="/app" className="no-underline opacity-80 hover:opacity-100">
              Dashboard
            </Link>
            <Link to="/app/team" className="no-underline opacity-80 hover:opacity-100">
              Team
            </Link>
            <Link to="/dev/outbox" className="no-underline opacity-80 hover:opacity-100">
              Dev outbox
            </Link>
            <button
              type="button"
              className="rounded-xl border border-[var(--line)] px-3 py-1"
              onClick={() => {
                void (async () => {
                  await client?.signOut();
                  setSession(null);
                })();
              }}
            >
              Sign out
            </button>
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-6 py-10">
        <Outlet />
      </main>
    </div>
  );
}
