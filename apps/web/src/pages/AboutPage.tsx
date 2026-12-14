import { Seo } from "../components/Seo";

export function AboutPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-6 px-6 py-12">
      <Seo
        title="About — AidSentry"
        description="AidSentry helps small Title IV schools meet the FTC GLBA Safeguards Rule without a security department."
        path="/about"
      />
      <h1 className="text-4xl">About AidSentry</h1>
      <p className="text-lg opacity-85">
        Small Title IV schools are held to the same Safeguards Rule expectations as large
        institutions — usually without a CISO. AidSentry is a self-serve product for school owners,
        financial aid directors, and part-time IT staff.
      </p>
      <p className="opacity-85">
        We generate versioned documents from your answers, track every control, and keep an
        audit-ready package ready for your Title IV compliance audit&apos;s GLBA section.
      </p>
    </div>
  );
}
