export interface CatalogControl {
  id: string;
  citation: string;
  title: string;
  explanation: string;
  evidenceExamples: string[];
  defaultRecurrence: "annual" | "quarterly" | "6-monthly" | "on_incident";
  exemptUnder5000: boolean;
  citationText: string;
  lastVerified: string;
}

export const GLBA_CATALOG_VERSION = "glba-v1";

/** Set true after Michael reviews citations against eCFR / FSA guidance. */
export const catalogReviewed = false;

export const GLBA_CONTROLS: CatalogControl[] = [
  {
    id: "QI",
    citation: "314.4(a)",
    title: "Qualified Individual named",
    explanation:
      "Someone at your school must be responsible for overseeing the information security program. For small schools this is often the owner, financial aid director, or a contracted IT provider — write the name down.",
    evidenceExamples: ["Appointment letter", "Org chart note", "Board minutes"],
    defaultRecurrence: "annual",
    exemptUnder5000: false,
    citationText:
      "Designate a qualified individual responsible for overseeing and implementing the information security program.",
    lastVerified: "2026-03-01",
  },
  {
    id: "RA",
    citation: "314.4(b)",
    title: "Written risk assessment",
    explanation:
      "Document how student and customer information could be exposed, what you rely on (email, SIS, payment processors), and what you do about those risks. Schools under 5,000 consumers may use a simpler written form.",
    evidenceExamples: ["Risk assessment PDF", "Questionnaire export"],
    defaultRecurrence: "annual",
    exemptUnder5000: true,
    citationText: "Base the security program on a written risk assessment.",
    lastVerified: "2026-03-01",
  },
  {
    id: "AC",
    citation: "314.4(c)(1)",
    title: "Access controls and reviews",
    explanation:
      "Only people who need student financial information should have access. Review accounts regularly and remove access when staff leave.",
    evidenceExamples: ["Access review spreadsheet", "Offboarding checklist"],
    defaultRecurrence: "quarterly",
    exemptUnder5000: false,
    citationText: "Implement and periodically review access controls, including least privilege.",
    lastVerified: "2026-03-01",
  },
  {
    id: "INV",
    citation: "314.4(c)(2)",
    title: "Data, systems and device inventory",
    explanation:
      "Know where customer information lives: student information systems, email, shared drives, laptops, and vendors. An inventory is the backbone of encryption and disposal decisions.",
    evidenceExamples: ["Asset inventory", "Data flow diagram"],
    defaultRecurrence: "annual",
    exemptUnder5000: false,
    citationText: "Identify and manage data, personnel, devices, systems, and facilities.",
    lastVerified: "2026-03-01",
  },
  {
    id: "ENC",
    citation: "314.4(c)(3)",
    title: "Encryption in transit and at rest",
    explanation:
      "Protect customer information with encryption when stored and when sent. Prefer HTTPS, encrypted disks, and vendor settings that keep data encrypted by default.",
    evidenceExamples: ["TLS screenshots", "Disk encryption policy"],
    defaultRecurrence: "annual",
    exemptUnder5000: false,
    citationText:
      "Protect customer information by encryption in transit and at rest, or compensating controls.",
    lastVerified: "2026-03-01",
  },
  {
    id: "SDLC",
    citation: "314.4(c)(4)",
    title: "Secure development / evaluate apps",
    explanation:
      "If you build or heavily customize software that handles customer information, follow secure development practices. For purchased systems, evaluate security before adopting them.",
    evidenceExamples: ["Vendor security questionnaire", "Change tickets"],
    defaultRecurrence: "annual",
    exemptUnder5000: false,
    citationText: "Adopt secure development practices and assess the security of applications.",
    lastVerified: "2026-03-01",
  },
  {
    id: "MFA",
    citation: "314.4(c)(5)",
    title: "Multi-factor authentication",
    explanation:
      "Anyone who can access customer information should use MFA — including staff email, SIS admins, and remote access. Password-only logins are a common audit finding.",
    evidenceExamples: ["MFA enrollment report", "IdP screenshots"],
    defaultRecurrence: "annual",
    exemptUnder5000: false,
    citationText:
      "Implement multi-factor authentication for individuals accessing customer information.",
    lastVerified: "2026-03-01",
  },
  {
    id: "DISP",
    citation: "314.4(c)(6)",
    title: "Secure disposal and retention",
    explanation:
      "Securely dispose of customer information no later than two years after last use unless retention is required, and review retention periodically.",
    evidenceExamples: ["Retention schedule", "Shredding/certificate logs"],
    defaultRecurrence: "annual",
    exemptUnder5000: false,
    citationText: "Securely dispose of customer information and periodically review retention.",
    lastVerified: "2026-03-01",
  },
  {
    id: "CHG",
    citation: "314.4(c)(7)",
    title: "Change management",
    explanation:
      "Track meaningful changes to systems that hold customer information — new vendors, network changes, major software updates — so nothing slips in unchecked.",
    evidenceExamples: ["Change log", "CAB notes"],
    defaultRecurrence: "annual",
    exemptUnder5000: false,
    citationText: "Develop, implement, and maintain procedures for change management.",
    lastVerified: "2026-03-01",
  },
  {
    id: "MON",
    citation: "314.4(c)(8)",
    title: "Monitor and log user activity",
    explanation:
      "Log and review activity on systems that store or transmit customer information so you can spot unusual access.",
    evidenceExamples: ["Log retention settings", "Weekly review notes"],
    defaultRecurrence: "annual",
    exemptUnder5000: false,
    citationText:
      "Monitor and log the activity of authorized users and detect unauthorized access.",
    lastVerified: "2026-03-01",
  },
  {
    id: "TEST",
    citation: "314.4(d)(2)",
    title: "Testing and vulnerability management",
    explanation:
      "Either continuously monitor or run annual penetration testing plus vulnerability scans at least every six months. Small schools under the exemption have reduced obligations for some testing elements.",
    evidenceExamples: ["Pen test report", "Scan summaries"],
    defaultRecurrence: "6-monthly",
    exemptUnder5000: true,
    citationText: "Regularly test or otherwise monitor the effectiveness of safeguards.",
    lastVerified: "2026-03-01",
  },
  {
    id: "TRN",
    citation: "314.4(e)",
    title: "Security awareness training",
    explanation:
      "Train staff who handle customer information on phishing, passwords, and how to report incidents. Keep attendance records.",
    evidenceExamples: ["Training roster", "Quiz completions"],
    defaultRecurrence: "annual",
    exemptUnder5000: false,
    citationText:
      "Provide personnel with security awareness training and utilize qualified information security personnel.",
    lastVerified: "2026-03-01",
  },
  {
    id: "VEND",
    citation: "314.4(f)",
    title: "Service provider oversight",
    explanation:
      "Vendors that receive customer information need contracts requiring safeguards, plus periodic oversight. Think SIS hosts, payment processors, and email providers.",
    evidenceExamples: ["Vendor list", "DPAs / contract clauses"],
    defaultRecurrence: "annual",
    exemptUnder5000: false,
    citationText: "Oversee service providers by due diligence, contracts, and periodic assessment.",
    lastVerified: "2026-03-01",
  },
  {
    id: "EVAL",
    citation: "314.4(g)",
    title: "Evaluate and adjust the program",
    explanation:
      "Revisit the program when operations, threats, or systems change — not only once a year on paper.",
    evidenceExamples: ["Annual review memo", "Change-triggered updates"],
    defaultRecurrence: "annual",
    exemptUnder5000: false,
    citationText:
      "Evaluate and adjust the information security program in light of testing results and material changes.",
    lastVerified: "2026-03-01",
  },
  {
    id: "IRP",
    citation: "314.4(h)",
    title: "Written incident response plan",
    explanation:
      "Write down who you call, how you contain an incident, and how you notify people. Schools under 5,000 consumers may have reduced IRP detail requirements, but auditors still expect a usable plan.",
    evidenceExamples: ["IRP document", "Tabletop notes"],
    defaultRecurrence: "annual",
    exemptUnder5000: true,
    citationText: "Establish a written incident response plan.",
    lastVerified: "2026-03-01",
  },
  {
    id: "BRD",
    citation: "314.4(i)",
    title: "Annual report to the board",
    explanation:
      "The qualified individual reports in writing at least annually to the board or a senior officer on the program's overall status.",
    evidenceExamples: ["Board report PDF", "Meeting minutes"],
    defaultRecurrence: "annual",
    exemptUnder5000: true,
    citationText:
      "Require the qualified individual to report in writing at least annually to the board or equivalent.",
    lastVerified: "2026-03-01",
  },
  {
    id: "FTC",
    citation: "314.4(j)",
    title: "FTC notification for large events",
    explanation:
      "If a breach affects 500 or more consumers, notify the FTC as required. Know the clock before an incident happens.",
    evidenceExamples: ["Notification runbook", "Prior FTC filings"],
    defaultRecurrence: "on_incident",
    exemptUnder5000: false,
    citationText: "Notify the Federal Trade Commission of certain notification events.",
    lastVerified: "2026-03-01",
  },
  {
    id: "FSA",
    citation: "ED/FSA",
    title: "Report suspected breaches to FSA",
    explanation:
      "Title IV schools must report suspected data breaches involving student aid information per ED/FSA guidance and SAIG expectations.",
    evidenceExamples: ["FSA notification template", "SAIG contacts"],
    defaultRecurrence: "on_incident",
    exemptUnder5000: false,
    citationText: "Report suspected breaches to Federal Student Aid consistent with ED guidance.",
    lastVerified: "2026-03-01",
  },
];

export function controlById(id: string): CatalogControl | undefined {
  return GLBA_CONTROLS.find((c) => c.id === id);
}
