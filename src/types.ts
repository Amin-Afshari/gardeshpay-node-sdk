export type PaymentStatus =
  | "CREATED"
  | "AWAITING_PAYMENT"
  | "SUCCEEDED"
  | "FAILED"
  | "EXPIRED"
  | "REVIEW"
  | "CANCELLED";

export type GardeshPayOptions = {
  /** API key from the merchant portal (per gateway). */
  apiKey: string;
  /** HMAC secret shown with the API key — used to sign every request. */
  hmacSecret: string;
  /**
   * Public Merchant API base including `/v1`, e.g.
   * `https://api.example.com/v1`
   */
  baseUrl: string;
  /** Optional fetch override (tests / custom agents). */
  fetch?: typeof fetch;
  /** Default timeout in ms (default 30_000). */
  timeoutMs?: number;
};

export type CreatePaymentInput = {
  orderRef: string;
  /** Integer amount in Iranian Rials. */
  amountRial: number;
  /** Buyer return URL after bank/checkout. Not proof of payment. */
  returnUrl: string;
  callbackUrl?: string;
  description?: string;
  expiresInSec?: number;
  gatewayId?: string;
  /** Buyer mobile (`09…` or `+98…`); stored/normalized as `+98…`. */
  customerMobile?: string;
  /** Buyer display name (max 128). */
  customerFullName?: string;
  /** Optional idempotency key; auto-generated UUID when omitted. */
  idempotencyKey?: string;
  correlationId?: string;
};

export type CreatePaymentResult = {
  paymentId: string;
  authority: string;
  checkoutUrl: string;
  /** Prefer this for redirect when present. */
  startPayUrl?: string;
  redirectUrl?: string;
  status: PaymentStatus;
  amountRial: number;
  organizationId?: string;
  expiresAt?: string;
  customerMobile?: string | null;
  customerFullName?: string | null;
};

export type PaymentResult = {
  paymentId: string;
  authority?: string;
  status: PaymentStatus;
  amountRial: number;
  orderRef?: string;
  checkoutUrl?: string;
  startPayUrl?: string;
  expiresAt?: string;
  verifiedAt?: string | null;
  reviewReason?: string | null;
  fraudCode?: string | null;
  customerMobile?: string | null;
  customerFullName?: string | null;
  [key: string]: unknown;
};

export type VerifyPaymentResult = {
  paymentId: string;
  status: PaymentStatus;
  amountRial: number;
  verifiedAt?: string | null;
  reviewReason?: string | null;
};

export type ProblemDetails = {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  code?: string;
  correlationId?: string;
  [key: string]: unknown;
};
