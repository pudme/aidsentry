import { Link } from "react-router-dom";
import { Seo } from "../components/Seo";

export function HowItWorksPage() {
  return (
    <div className="mx-auto max-w-5xl space-y-8 px-6 py-12">
      <Seo
        title="How it works — AidSentry"
        description="Answer plain-language questions, generate your WISP and policies, and track Safeguards Rule controls through audit season."
        path="/how-it-works"
      />
      <h1 className="text-4xl">How it works</h1>
      <p className="max-w-2xl text-lg opacity-85">
        AidSentry turns the FTC Safeguards Rule into a checklist your school can finish without a
        security team.
      </p>
      <ol className="max-w-2xl list-decimal space-y-4 pl-5">
        <li>
          <strong>Check readiness</strong> with the free 15-question quiz — no login required.
        </li>
        <li>
          <strong>Create your school account</strong> and answer the onboarding questionnaire in
          about 15 minutes.
        </li>
        <li>
          <strong>Generate documents</strong> — WISP, risk assessment, policies, and an incident
          response plan pre-filled from your answers.
        </li>
        <li>
          <strong>Track controls</strong> with owners, due dates, and evidence until audit season.
        </li>
      </ol>
      <Link
        to="/quiz"
        className="inline-block rounded-xl bg-[var(--accent)] px-5 py-3 text-sm font-medium text-white no-underline"
      >
        Start with the free quiz
      </Link>
    </div>
  );
}
