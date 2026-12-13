import { randomUUID } from "node:crypto";
import {
  AppError,
  type CreateCheckoutSessionInput,
  type CreatePortalSessionInput,
  type PaymentEvent,
  type Payments,
} from "@aidsentry/core";

const FIXTURE_EVENTS: Record<string, PaymentEvent> = {
  "checkout.session.completed": {
    id: "evt_local_checkout_completed",
    type: "checkout.session.completed",
    data: { object: { id: "cs_local_test", mode: "subscription", status: "complete" } },
  },
  "customer.subscription.updated": {
    id: "evt_local_subscription_updated",
    type: "customer.subscription.updated",
    data: { object: { id: "sub_local_test", status: "active" } },
  },
};

export class LocalPayments implements Payments {
  async createCheckoutSession(
    input: CreateCheckoutSessionInput,
  ): Promise<{ id: string; url: string }> {
    const id = `cs_local_${randomUUID()}`;
    return {
      id,
      url: `${input.successUrl}${input.successUrl.includes("?") ? "&" : "?"}session_id=${id}`,
    };
  }

  async createPortalSession(input: CreatePortalSessionInput): Promise<{ url: string }> {
    return { url: input.returnUrl };
  }

  async constructEvent(rawBody: string | Buffer, signature: string): Promise<PaymentEvent> {
    if (!signature.startsWith("local_")) {
      throw new AppError("UNAUTHORIZED", "Invalid local Stripe signature", 401);
    }
    const parsed = JSON.parse(typeof rawBody === "string" ? rawBody : rawBody.toString("utf8")) as {
      type?: string;
    };
    const type = parsed.type ?? "checkout.session.completed";
    return (
      FIXTURE_EVENTS[type] ?? {
        id: `evt_local_${randomUUID()}`,
        type,
        data: parsed,
      }
    );
  }

  simulate(eventType: string): PaymentEvent {
    return (
      FIXTURE_EVENTS[eventType] ?? {
        id: `evt_local_${randomUUID()}`,
        type: eventType,
        data: {},
      }
    );
  }
}
