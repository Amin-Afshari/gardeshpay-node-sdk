import { hmacSha256Hex, safeEqualHex } from "./hmac.js";

export type WebhookHeaders = Record<string, string | string[] | undefined>;

function header(headers: WebhookHeaders, name: string): string | undefined {
  const direct = headers[name] ?? headers[name.toLowerCase()];
  if (Array.isArray(direct)) return direct[0];
  if (typeof direct === "string") return direct;
  // case-insensitive fallback
  const key = Object.keys(headers).find((k) => k.toLowerCase() === name.toLowerCase());
  if (!key) return undefined;
  const v = headers[key];
  return Array.isArray(v) ? v[0] : v;
}

/**
 * Verify an inbound GardeshPay / PayGate365 webhook.
 *
 * Live notification-service signs with:
 * - `X-PayGate-Signature: sha256=<hex(HMAC-SHA256(secret, `${t}.${rawBody}`))>`
 * - `X-PayGate-Timestamp: <unix seconds>`
 *
 * Docs also mention `X-PG365-Signature: t=…,v1=…` — both are accepted.
 *
 * Webhooks are **notifications only**. Always call `payments.verify` (or GET)
 * before fulfilling an order.
 */
export function verifyWebhook(opts: {
  secret: string;
  rawBody: string | Buffer;
  headers: WebhookHeaders;
  /** Max clock skew in seconds (default 300). */
  skewSeconds?: number;
  nowSeconds?: number;
}): { ok: true; timestamp: string; eventType?: string } | { ok: false; reason: string } {
  const skew = opts.skewSeconds ?? 300;
  const now = opts.nowSeconds ?? Math.floor(Date.now() / 1000);
  const raw = typeof opts.rawBody === "string" ? opts.rawBody : opts.rawBody.toString("utf8");

  const paygateSig = header(opts.headers, "X-PayGate-Signature");
  const paygateTs = header(opts.headers, "X-PayGate-Timestamp");
  if (paygateSig && paygateTs) {
    const ts = Number(paygateTs);
    if (!Number.isFinite(ts) || Math.abs(now - ts) > skew) {
      return { ok: false, reason: "timestamp skew" };
    }
    const expectedHex = hmacSha256Hex(opts.secret, `${paygateTs}.${raw}`);
    const presented = paygateSig.replace(/^sha256=/i, "").trim();
    if (!safeEqualHex(expectedHex, presented)) {
      return { ok: false, reason: "invalid signature" };
    }
    return {
      ok: true,
      timestamp: paygateTs,
      eventType: header(opts.headers, "X-PayGate-Event"),
    };
  }

  const pg365 = header(opts.headers, "X-PG365-Signature");
  if (pg365) {
    // Format: t=<unix>,v1=<hex>
    const parts = Object.fromEntries(
      pg365.split(",").map((p) => {
        const [k, ...rest] = p.trim().split("=");
        return [k, rest.join("=")];
      }),
    ) as Record<string, string>;
    const t = parts.t;
    const v1 = parts.v1;
    if (!t || !v1) return { ok: false, reason: "malformed X-PG365-Signature" };
    const ts = Number(t);
    if (!Number.isFinite(ts) || Math.abs(now - ts) > skew) {
      return { ok: false, reason: "timestamp skew" };
    }
    const expected = hmacSha256Hex(opts.secret, `${t}.${raw}`);
    if (!safeEqualHex(expected, v1)) {
      return { ok: false, reason: "invalid signature" };
    }
    return { ok: true, timestamp: t };
  }

  return { ok: false, reason: "missing webhook signature headers" };
}
