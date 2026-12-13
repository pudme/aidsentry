import Stripe from "stripe";
import {
  AppError,
  type CreateCheckoutSessionInput,
  type CreatePortalSessionInput,
  type PaymentEvent,
  type Payments,
} from "@aidsentry/core";

export interface AwsStripePaymentsOptions {
  secretKey: string;
  webhookSecret: string;
  apiVersion?: Stripe.LatestApiVersion;
}

export class AwsStripePayments implements Payments {
  private readonly stripe: Stripe;
  private readonly webhookSecret: string;

  constructor(options: AwsStripePaymentsOptions) {
    this.stripe = new Stripe(options.secretKey, {
      apiVersion: options.apiVersion ?? "2025-10-29.clover",
    });
    this.webhookSecret = options.webhookSecret;
  }

  async createCheckoutSession(
    input: CreateCheckoutSessionInput,
  ): Promise<{ id: string; url: string }> {
    const session = await this.stripe.checkout.sessions.create({
      mode: input.mode,
      customer_email: input.customerEmail,
      line_items: [{ price: input.priceId, quantity: 1 }],
      success_url: input.successUrl,
      cancel_url: input.cancelUrl,
      client_reference_id: input.clientReferenceId ?? input.orgId,
      metadata: { orgId: input.orgId },
    });
    if (!session.url) {
      throw new AppError("INTERNAL", "Stripe Checkout session missing URL", 500);
    }
    return { id: session.id, url: session.url };
  }

  async createPortalSession(input: CreatePortalSessionInput): Promise<{ url: string }> {
    const session = await this.stripe.billingPortal.sessions.create({
      customer: input.customerId,
      return_url: input.returnUrl,
    });
    return { url: session.url };
  }

  async constructEvent(rawBody: string | Buffer, signature: string): Promise<PaymentEvent> {
    try {
      const event = this.stripe.webhooks.constructEvent(rawBody, signature, this.webhookSecret);
      return { id: event.id, type: event.type, data: event.data };
    } catch {
      throw new AppError("UNAUTHORIZED", "Invalid Stripe webhook signature", 401);
    }
  }
}
