import { LocalPayments } from "@aidsentry/adapters/local";

const eventType = process.argv[2] ?? "checkout.session.completed";
const payments = new LocalPayments();
const event = payments.simulate(eventType);
console.log(JSON.stringify({ ok: true, event }, null, 2));
