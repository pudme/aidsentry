import { QUIZ_QUESTIONS, type QuizAnswerValue } from "@aidsentry/core/quiz";
import { useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Seo } from "../components/Seo";

interface RequirementResult {
  questionId: string;
  controlId: string;
  title: string;
  citation: string;
  answer: QuizAnswerValue;
  band: "red" | "amber" | "green";
  explanation: string;
}

interface QuizResult {
  score: number;
  overallBand: "red" | "amber" | "green";
  requirements: RequirementResult[];
  topGaps: RequirementResult[];
  emailed?: boolean;
}

const bandColor: Record<string, string> = {
  green: "text-[var(--accent)]",
  amber: "text-[#8a5a00]",
  red: "text-[var(--danger)]",
};

export function QuizPage() {
  const formOpenedAt = useMemo(() => Date.now(), []);
  const [answers, setAnswers] = useState<Record<string, QuizAnswerValue>>({});
  const [step, setStep] = useState<"questions" | "result" | "email">("questions");
  const [result, setResult] = useState<QuizResult | null>(null);
  const [email, setEmail] = useState("");
  const [school, setSchool] = useState("");
  const [consent, setConsent] = useState(false);
  const [honeypot, setHoneypot] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [emailSent, setEmailSent] = useState(false);

  async function submitAnswers(extra?: {
    email?: string;
    school?: string;
    consent?: boolean;
  }): Promise<QuizResult | null> {
    setBusy(true);
    setError(null);
    try {
      const payload = {
        answers: QUIZ_QUESTIONS.map((q) => ({
          questionId: q.id,
          value: answers[q.id] ?? "not_sure",
        })),
        formOpenedAt,
        companyWebsite: honeypot,
        ...extra,
      };
      const res = await fetch("/api/public/quiz", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = (await res.json()) as QuizResult & {
        ignored?: boolean;
        error?: { message: string };
        emailed?: boolean;
      };
      if (!res.ok) {
        setError(body.error?.message ?? "Something went wrong");
        return null;
      }
      if (body.ignored) {
        setError(null);
        return null;
      }
      setResult(body);
      return body;
    } catch {
      setError("Network error — try again");
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function onScore(e: FormEvent) {
    e.preventDefault();
    if (QUIZ_QUESTIONS.some((q) => !answers[q.id])) {
      setError("Please answer every question.");
      return;
    }
    const scored = await submitAnswers();
    if (scored) setStep("result");
  }

  async function onEmailReport(e: FormEvent) {
    e.preventDefault();
    if (!consent) {
      setError("Consent is required to email your report.");
      return;
    }
    const scored = await submitAnswers({ email, school, consent: true });
    if (scored?.emailed) {
      setEmailSent(true);
      setStep("result");
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-8 px-6 py-12">
      <Seo
        title="Are you GLBA-ready? — AidSentry quiz"
        description="Free 15-question GLBA readiness quiz for Title IV schools. No login required."
        path="/quiz"
      />
      <h1 className="text-4xl">Are you GLBA-ready?</h1>
      <p className="opacity-85">
        Fifteen yes / no / not-sure questions mapped to Safeguards Rule controls. No login. Not
        legal advice.
      </p>

      {/* honeypot */}
      <label className="absolute -left-[9999px] top-auto h-px w-px overflow-hidden" aria-hidden>
        Company website
        <input
          tabIndex={-1}
          autoComplete="off"
          value={honeypot}
          onChange={(e) => setHoneypot(e.target.value)}
        />
      </label>

      {step === "questions" && (
        <form className="space-y-8" onSubmit={onScore}>
          {QUIZ_QUESTIONS.map((q, index) => (
            <fieldset key={q.id} className="space-y-3 border-t border-[var(--line)] pt-6">
              <legend className="text-lg font-medium">
                {index + 1}. {q.prompt}
              </legend>
              <p className="text-sm opacity-70">{q.help}</p>
              <div className="flex flex-wrap gap-3">
                {(["yes", "no", "not_sure"] as const).map((value) => (
                  <label key={value} className="flex cursor-pointer items-center gap-2 text-sm">
                    <input
                      type="radio"
                      name={q.id}
                      value={value}
                      checked={answers[q.id] === value}
                      onChange={() => setAnswers((prev) => ({ ...prev, [q.id]: value }))}
                    />
                    {value === "not_sure" ? "Not sure" : value === "yes" ? "Yes" : "No"}
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
          {error && <p className="text-[var(--danger)]">{error}</p>}
          <button
            type="submit"
            disabled={busy}
            className="rounded-xl bg-[var(--accent)] px-5 py-3 text-sm font-medium text-white disabled:opacity-60"
          >
            {busy ? "Scoring…" : "See my score"}
          </button>
        </form>
      )}

      {step === "result" && result && (
        <section className="space-y-6">
          <p className={`text-5xl font-semibold ${bandColor[result.overallBand]}`}>
            {result.score}
            <span className="text-2xl opacity-70"> / 100</span>
          </p>
          <p className="text-lg capitalize opacity-85">Overall: {result.overallBand}</p>
          <div className="space-y-3">
            <h2 className="text-2xl">By requirement</h2>
            <ul className="space-y-2">
              {result.requirements.map((r) => (
                <li key={r.questionId} className="flex flex-wrap gap-2 text-sm">
                  <span className={`font-medium capitalize ${bandColor[r.band]}`}>{r.band}</span>
                  <span>
                    {r.title} ({r.citation})
                  </span>
                </li>
              ))}
            </ul>
          </div>
          {result.topGaps.length > 0 && (
            <div className="space-y-3">
              <h2 className="text-2xl">Top gaps</h2>
              {result.topGaps.map((g) => (
                <div key={g.questionId} className="space-y-1 border-t border-[var(--line)] pt-4">
                  <p className="font-medium">
                    {g.title}{" "}
                    <span className={`text-sm capitalize ${bandColor[g.band]}`}>({g.band})</span>
                  </p>
                  <p className="text-sm opacity-80">{g.explanation}</p>
                </div>
              ))}
            </div>
          )}
          {!emailSent ? (
            <button
              type="button"
              className="rounded-xl bg-[var(--accent)] px-5 py-3 text-sm font-medium text-white"
              onClick={() => setStep("email")}
            >
              Email me my full gap report
            </button>
          ) : (
            <p className="text-[var(--accent)]">
              Report emailed. Check your inbox (and outbox in local mode).
            </p>
          )}
          <p className="text-sm opacity-70">
            Template generated by AidSentry. Not legal advice. Review with your qualified individual
            or counsel.{" "}
            <Link to="/sign-up" className="text-[var(--accent)]">
              Create an account
            </Link>
          </p>
        </section>
      )}

      {step === "email" && (
        <form className="space-y-4" onSubmit={onEmailReport}>
          <h2 className="text-2xl">Email me my full gap report</h2>
          <label className="block space-y-1 text-sm">
            Work email
            <input
              required
              type="email"
              className="w-full rounded-lg border border-[var(--line)] bg-white/70 px-3 py-2"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <label className="block space-y-1 text-sm">
            School name
            <input
              required
              className="w-full rounded-lg border border-[var(--line)] bg-white/70 px-3 py-2"
              value={school}
              onChange={(e) => setSchool(e.target.value)}
            />
          </label>
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
            />
            I agree to receive this report and occasional AidSentry product emails. I can
            unsubscribe anytime.
          </label>
          {error && <p className="text-[var(--danger)]">{error}</p>}
          <div className="flex gap-3">
            <button
              type="submit"
              disabled={busy}
              className="rounded-xl bg-[var(--accent)] px-5 py-3 text-sm font-medium text-white disabled:opacity-60"
            >
              {busy ? "Sending…" : "Send my report"}
            </button>
            <button type="button" className="text-sm underline" onClick={() => setStep("result")}>
              Back
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
