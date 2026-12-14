import type { CatalogControl } from "../catalog/glba-v1.js";

export type QuizAnswerValue = "yes" | "no" | "not_sure";

export interface QuizQuestion {
  id: string;
  controlId: CatalogControl["id"];
  prompt: string;
  help: string;
}

/** Fifteen plain-language questions mapped 1:1 onto catalog controls (excludes FTC/FSA incident items). */
export const QUIZ_QUESTIONS: QuizQuestion[] = [
  {
    id: "q_qi",
    controlId: "QI",
    prompt:
      "Have you named a specific person responsible for your school's information security program?",
    help: "Often the owner, financial aid director, or contracted IT lead.",
  },
  {
    id: "q_ra",
    controlId: "RA",
    prompt:
      "Do you have a written risk assessment that covers where student financial information is stored and how it could be exposed?",
    help: "A short document is fine for small schools — it must be written down.",
  },
  {
    id: "q_ac",
    controlId: "AC",
    prompt:
      "Do you review who can access student financial aid systems at least quarterly and remove access when staff leave?",
    help: "Least privilege and access reviews are common Title IV audit findings.",
  },
  {
    id: "q_inv",
    controlId: "INV",
    prompt:
      "Do you keep an inventory of systems, devices, and vendors that hold or process customer information?",
    help: "Include SIS, email, shared drives, and payment processors.",
  },
  {
    id: "q_enc",
    controlId: "ENC",
    prompt:
      "Is customer information encrypted in transit (HTTPS) and at rest on devices and cloud systems you control?",
    help: "Prefer built-in encryption settings from your vendors where possible.",
  },
  {
    id: "q_sdlc",
    controlId: "SDLC",
    prompt:
      "Before adopting software that touches customer information, do you evaluate its security (or follow a secure change process for custom tools)?",
    help: "Bought systems count — ask vendors for security basics.",
  },
  {
    id: "q_mfa",
    controlId: "MFA",
    prompt:
      "Is multi-factor authentication required for staff who can access customer information (email, SIS, remote access)?",
    help: "Password-only admin access is a frequent gap.",
  },
  {
    id: "q_disp",
    controlId: "DISP",
    prompt:
      "Do you securely dispose of customer information when it is no longer needed and review retention at least annually?",
    help: "Shredding, secure wipe, and a written retention schedule all help.",
  },
  {
    id: "q_chg",
    controlId: "CHG",
    prompt:
      "Do you track meaningful changes to systems that hold customer information (new vendors, network changes, major updates)?",
    help: "A simple change log is enough to start.",
  },
  {
    id: "q_mon",
    controlId: "MON",
    prompt:
      "Do you log and periodically review user activity on systems that store or transmit customer information?",
    help: "Even basic vendor audit logs reviewed monthly count.",
  },
  {
    id: "q_test",
    controlId: "TEST",
    prompt:
      "Do you run vulnerability scans at least every six months (or continuous monitoring) and address high findings?",
    help: "Small schools may use lighter testing under the under-5,000 exemption — still plan for it.",
  },
  {
    id: "q_trn",
    controlId: "TRN",
    prompt:
      "Do staff who handle customer information receive security awareness training at least annually?",
    help: "Keep a roster of who completed training.",
  },
  {
    id: "q_vend",
    controlId: "VEND",
    prompt:
      "Do contracts with service providers that receive customer information require safeguards, and do you review those vendors periodically?",
    help: "SIS hosts, payment processors, and email providers are typical vendors.",
  },
  {
    id: "q_eval",
    controlId: "EVAL",
    prompt:
      "Do you update your information security program when systems, vendors, or threats change — not only once a year?",
    help: "Note material changes and adjust controls accordingly.",
  },
  {
    id: "q_irp",
    controlId: "IRP",
    prompt:
      "Do you have a written incident response plan that names who to call and how you would notify people after a breach?",
    help: "A usable one-pager beats an unread binder.",
  },
];
