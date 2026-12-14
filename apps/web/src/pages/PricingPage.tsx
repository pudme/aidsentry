import { PLANS } from "@aidsentry/core/plans";
import { Link } from "react-router-dom";
import { Seo } from "../components/Seo";

export function PricingPage() {
  return (
    <div className="mx-auto max-w-5xl space-y-8 px-6 py-12">
      <Seo
        title="Pricing — AidSentry"
        description="Audit Pack and monthly plans for small Title IV schools. Clear pricing, no consultant retainers."
        path="/pricing"
      />
      <h1 className="text-4xl">Pricing</h1>
      <p className="max-w-2xl text-lg opacity-85">
        Built for cosmetology, barber, trade, and small private colleges. Stripe checkout lands in a
        later phase — plans below are the product prices.
      </p>
      <div className="grid gap-8 md:grid-cols-2">
        {PLANS.map((plan) => (
          <section key={plan.id} className="space-y-3 border-t border-[var(--line)] pt-6">
            <h2 className="text-2xl">
              {plan.name} <span className="text-lg font-normal opacity-70">{plan.priceLabel}</span>
            </h2>
            <p className="opacity-85">{plan.summary}</p>
            <ul className="list-disc space-y-1 pl-5 text-sm opacity-90">
              {plan.highlights.map((h) => (
                <li key={h}>{h}</li>
              ))}
            </ul>
            <Link to="/sign-up" className="inline-block text-sm text-[var(--accent)] no-underline">
              {plan.cta} →
            </Link>
          </section>
        ))}
      </div>
    </div>
  );
}
