import { Seo } from "../components/Seo";

export function SecurityPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-6 px-6 py-12">
      <Seo
        title="Security — AidSentry"
        description="How AidSentry protects tenant data: MFA, encryption, tenant isolation, and least-privilege access."
        path="/security"
      />
      <h1 className="text-4xl">Security</h1>
      <ul className="list-disc space-y-3 pl-5 opacity-90">
        <li>MFA required for every user account.</li>
        <li>Tenant isolation: organization ID comes only from verified tokens.</li>
        <li>Encryption at rest with customer-managed keys; TLS in transit.</li>
        <li>We do not store student SSNs or financial aid records — only program facts.</li>
        <li>Public quiz endpoints are rate-limited with honeypot and timing checks.</li>
      </ul>
    </div>
  );
}
