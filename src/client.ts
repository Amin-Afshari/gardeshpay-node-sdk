import { GardeshPayError } from "./errors.js";
import { newIdempotencyKey, newNonce, signMerchantRequest, unixSeconds } from "./hmac.js";
import type {
  CreatePaymentInput,
  CreatePaymentResult,
  GardeshPayOptions,
  PaymentResult,
  ProblemDetails,
  VerifyPaymentResult,
} from "./types.js";

type RequestOpts = {
  method: "GET" | "POST";
  path: string;
  body?: unknown;
  idempotencyKey?: string;
  correlationId?: string;
};

export class GardeshPay {
  readonly apiKey: string;
  readonly hmacSecret: string;
  readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;
  private readonly timeoutMs: number;

  constructor(options: GardeshPayOptions) {
    if (!options?.apiKey?.trim()) throw new Error("apiKey is required");
    if (!options?.hmacSecret?.trim()) throw new Error("hmacSecret is required");
    if (!options?.baseUrl?.trim()) throw new Error("baseUrl is required (include /v1)");
    this.apiKey = options.apiKey.trim();
    this.hmacSecret = options.hmacSecret.trim();
    this.baseUrl = options.baseUrl.replace(/\/+$/, "");
    this.fetchImpl = options.fetch ?? fetch;
    this.timeoutMs = options.timeoutMs ?? 30_000;
  }

  /** Create a payment and get checkout / start-pay URLs. */
  async createPayment(input: CreatePaymentInput): Promise<CreatePaymentResult> {
    const data = await this.request<CreatePaymentResult>({
      method: "POST",
      path: "/payments",
      body: compact({
        orderRef: input.orderRef,
        amountRial: input.amountRial,
        returnUrl: input.returnUrl,
        callbackUrl: input.callbackUrl,
        description: input.description,
        expiresInSec: input.expiresInSec,
        gatewayId: input.gatewayId,
        customerMobile: input.customerMobile,
        customerFullName: input.customerFullName,
      }),
      idempotencyKey: input.idempotencyKey ?? newIdempotencyKey(),
      correlationId: input.correlationId,
    });
    return data;
  }

  /** GET payment status (masked). */
  async getPayment(paymentId: string): Promise<PaymentResult> {
    return this.request<PaymentResult>({
      method: "GET",
      path: `/payments/${encodeURIComponent(paymentId)}`,
    });
  }

  /**
   * Authoritative verify before fulfillment (idempotent).
   * Fulfill only when `status === "SUCCEEDED"`.
   */
  async verifyPayment(
    paymentId: string,
    opts?: { idempotencyKey?: string },
  ): Promise<VerifyPaymentResult> {
    return this.request<VerifyPaymentResult>({
      method: "POST",
      path: `/payments/${encodeURIComponent(paymentId)}/verify`,
      // Empty body — matches typical verify clients; HMAC hashes empty string.
      idempotencyKey: opts?.idempotencyKey ?? newIdempotencyKey(),
    });
  }

  private async request<T>(opts: RequestOpts): Promise<T> {
    const pathWithQuery = opts.path.startsWith("/") ? opts.path : `/${opts.path}`;
    const url = `${this.baseUrl}${pathWithQuery}`;
    const bodyText =
      opts.method === "GET" || opts.body === undefined ? "" : JSON.stringify(opts.body ?? {});
    const timestamp = unixSeconds();
    const nonce = newNonce();
    // Sign against the public path as exposed under /v1 (matches Java filter).
    const signPath = `/v1${pathWithQuery}`;
    const signature = signMerchantRequest({
      secret: this.hmacSecret,
      method: opts.method,
      pathWithQuery: signPath,
      timestamp,
      nonce,
      body: bodyText,
    });

    const headers: Record<string, string> = {
      Accept: "application/json",
      "X-Api-Key": this.apiKey,
      "X-Timestamp": timestamp,
      "X-Nonce": nonce,
      "X-Signature": signature,
    };
    if (bodyText) headers["Content-Type"] = "application/json";
    if (opts.idempotencyKey) headers["Idempotency-Key"] = opts.idempotencyKey;
    if (opts.correlationId) headers["X-Correlation-Id"] = opts.correlationId;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    let res: Response;
    try {
      res = await this.fetchImpl(url, {
        method: opts.method,
        headers,
        body: bodyText || undefined,
        signal: controller.signal,
      });
    } catch (err) {
      clearTimeout(timer);
      throw new GardeshPayError(
        err instanceof Error ? err.message : "network error",
        { status: 0 },
      );
    } finally {
      clearTimeout(timer);
    }

    const text = await res.text();
    let json: unknown = undefined;
    if (text) {
      try {
        json = JSON.parse(text);
      } catch {
        json = undefined;
      }
    }

    if (!res.ok) {
      const problem = (json && typeof json === "object" ? json : undefined) as
        | ProblemDetails
        | undefined;
      throw new GardeshPayError(problem?.detail || problem?.title || `HTTP ${res.status}`, {
        status: res.status,
        code: problem?.code,
        correlationId: problem?.correlationId,
        problem,
        bodyText: text,
      });
    }

    if (json && typeof json === "object" && "data" in json) {
      return (json as { data: T }).data;
    }
    return json as T;
  }
}

/** Drop undefined/null so JSON + HMAC only cover intentional fields. */
function compact<T extends Record<string, unknown>>(fields: T): Partial<T> {
  const out: Partial<T> = {};
  for (const [key, value] of Object.entries(fields)) {
    if (value === undefined || value === null) continue;
    (out as Record<string, unknown>)[key] = value;
  }
  return out;
}
