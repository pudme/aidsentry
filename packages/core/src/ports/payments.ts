export type CheckoutMode = "payment" | "subscription";

export interface CreateCheckoutSessionInput {
  orgId: string;
  customerEmail: string;
  priceId: string;
  mode: CheckoutMode;
  successUrl: string;
  cancelUrl: string;
  clientReferenceId?: string;
}

export interface CreatePortalSessionInput {
  customerId: string;
  returnUrl: string;
}

export interface PaymentEvent {
  id: string;
  type: string;
  data: unknown;
}

export interface Payments {
  createCheckoutSession(input: CreateCheckoutSessionInput): Promise<{ id: string; url: string }>;
  createPortalSession(input: CreatePortalSessionInput): Promise<{ url: string }>;
  constructEvent(rawBody: string | Buffer, signature: string): Promise<PaymentEvent>;
}
