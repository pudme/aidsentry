import { Link, Outlet } from "react-router-dom";

export function PublicLayout() {
  return (
    <div className="min-h-screen">
      <header className="border-b border-[var(--line)] bg-[rgba(247,243,234,0.85)] backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <Link
            to="/"
            className="text-xl font-semibold tracking-tight text-[var(--ink)] no-underline"
          >
            AidSentry
          </Link>
          <nav className="flex gap-4 text-sm">
            <Link
              to="/sign-in"
              className="text-[var(--ink)] no-underline opacity-80 hover:opacity-100"
            >
              Sign in
            </Link>
            <Link
              to="/sign-up"
              className="text-[var(--ink)] no-underline opacity-80 hover:opacity-100"
            >
              Sign up
            </Link>
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-6 py-10">
        <Outlet />
      </main>
    </div>
  );
}
