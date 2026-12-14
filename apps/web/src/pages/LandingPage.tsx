import { Link } from "react-router-dom";
import { Seo } from "../components/Seo";

export function LandingPage() {
  return (
    <>
      <Seo
        title="AidSentry — GLBA compliance for colleges"
        description="Pass your Title IV audit's GLBA section without hiring a consultant. Built for small Title IV schools."
        path="/"
      />
      <section className="relative overflow-hidden">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_80%_20%,rgba(15,107,92,0.18),transparent_55%),linear-gradient(120deg,rgba(18,38,58,0.06),transparent_40%)]"
        />
        <div className="relative mx-auto flex min-h-[70vh] max-w-5xl flex-col justify-center gap-6 px-6 py-16">
          <p className="font-display text-5xl leading-none tracking-tight text-[var(--ink)] md:text-7xl">
            AidSentry
          </p>
          <h1 className="max-w-3xl text-3xl leading-tight md:text-4xl">
            GLBA compliance for colleges
          </h1>
          <p className="max-w-2xl text-lg leading-relaxed opacity-85">
            Pass your Title IV audit&apos;s GLBA section without hiring a consultant.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link
              to="/quiz"
              className="rounded-xl bg-[var(--accent)] px-5 py-3 text-sm font-medium text-white no-underline"
            >
              Take the free GLBA quiz
            </Link>
            <Link
              to="/how-it-works"
              className="rounded-xl border border-[var(--line)] bg-white/50 px-5 py-3 text-sm no-underline"
            >
              How it works
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
