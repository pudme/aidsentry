export type PlanId = "audit_pack" | "starter" | "growth" | "pro";

export interface Plan {
  id: PlanId;
  name: string;
  priceLabel: string;
  billing: "one_time" | "monthly";
  amountUsd: number;
  summary: string;
  highlights: string[];
  cta: string;
}

/** Public pricing copy. Stripe price IDs stay in config/SSM — never trust the client. */
export const PLANS: Plan[] = [
  {
    id: "audit_pack",
    name: "Audit Pack",
    priceLabel: "$499",
    billing: "one_time",
    amountUsd: 499,
    summary: "One-time package to get audit-ready documents and a control tracker for this season.",
    highlights: [
      "WISP, risk assessment, and core policies from your answers",
      "Control tracker with evidence slots",
      "Audit-ready PDF export",
    ],
    cta: "Buy Audit Pack",
  },
  {
    id: "starter",
    name: "Starter",
    priceLabel: "$99/mo",
    billing: "monthly",
    amountUsd: 99,
    summary: "Ongoing reminders and document updates for the smallest Title IV schools.",
    highlights: ["Everything in Audit Pack", "Task reminders", "Annual board report draft"],
    cta: "Start Starter",
  },
  {
    id: "growth",
    name: "Growth",
    priceLabel: "$199/mo",
    billing: "monthly",
    amountUsd: 199,
    summary: "For schools with a few campuses or a shared IT provider.",
    highlights: ["Everything in Starter", "Vendor oversight workspace", "Extra seats"],
    cta: "Start Growth",
  },
  {
    id: "pro",
    name: "Pro",
    priceLabel: "$299/mo",
    billing: "monthly",
    amountUsd: 299,
    summary: "Highest-touch plan before you need a dedicated security consultant.",
    highlights: ["Everything in Growth", "Incident workspace", "Priority email support"],
    cta: "Start Pro",
  },
];

export function planById(id: PlanId): Plan | undefined {
  return PLANS.find((p) => p.id === id);
}
