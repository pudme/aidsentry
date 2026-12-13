import { Link, Route, Routes } from "react-router-dom";
import { DevOutboxPage } from "./pages/DevOutboxPage";
import { HomePage } from "./pages/HomePage";

export function App() {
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
            <Link to="/" className="text-[var(--ink)] no-underline opacity-80 hover:opacity-100">
              Home
            </Link>
            <Link
              to="/dev/outbox"
              className="text-[var(--ink)] no-underline opacity-80 hover:opacity-100"
            >
              Dev outbox
            </Link>
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-6 py-10">
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/dev/outbox" element={<DevOutboxPage />} />
        </Routes>
      </main>
    </div>
  );
}
