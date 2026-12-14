import { useEffect, useState } from "react";
import { Seo } from "../components/Seo";
import { loadConfig } from "../config";

export function ContactPage() {
  const [supportEmail, setSupportEmail] = useState("support@aidsentry.local");

  useEffect(() => {
    void loadConfig().then((cfg) => setSupportEmail(cfg.supportEmail));
  }, []);

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-6 py-12">
      <Seo
        title="Contact — AidSentry"
        description="Contact AidSentry support for product questions about GLBA readiness for Title IV schools."
        path="/contact"
      />
      <h1 className="text-4xl">Contact</h1>
      <p className="text-lg opacity-85">
        Email{" "}
        <a className="text-[var(--accent)]" href={`mailto:${supportEmail}`}>
          {supportEmail}
        </a>{" "}
        for product questions. For compliance decisions, talk to your qualified individual or
        counsel.
      </p>
    </div>
  );
}
